import { useMoneyMarket } from "@galacticcouncil/money-market/react"
import {
  keepPreviousData,
  queryOptions,
  useQueries,
  useQuery,
} from "@tanstack/react-query"
import {
  millisecondsInHour,
  secondsInDay,
  secondsInHour,
} from "date-fns/constants"
import { type Hex, multicall3Abi } from "viem"

import {
  AAVE_ORACLE_ABI,
  LOOPER_POSITION_ABI,
} from "@/modules/strategies/looper/config/abi"
import { LOOPER_QUERY_KEY_PREFIX } from "@/modules/strategies/looper/config/constants"
import { LOOPER_FACTORY_DEPLOY_BLOCK } from "@/modules/strategies/looper/config/pairs"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import {
  type CostStep,
  type CostUnit,
  PNL_RANGE_MS,
  toCostSteps,
} from "@/modules/strategies/looper/utils/pnlHistory"
import { type TProviderContext, useRpcProvider } from "@/providers/rpcProvider"
import { useLooperStore } from "@/states/looper"

type Evm = TProviderContext["evm"]

type PositionRef = {
  address: Hex
  collateral: Hex
  debt: Hex
  // the market's PoolAddressesProvider, which names its price oracle
  addressesProvider: Hex
}

export type PnlHistoryPoint = {
  // the block's own timestamp, unix seconds
  time: number
  block: bigint
  // collateral base units
  nav: bigint
  principal: bigint
  // the collateral's and the debt's USD prices at the Aave oracle
  price: bigint
  debtPrice: bigint
}

export type PnlHistory = {
  creationBlock: bigint
  // unix seconds
  creationTimestamp: number
  points: PnlHistoryPoint[]
}

// blocks, about half a day
const ANCHOR_INTERVAL = 20_000n

const WEEK_SECONDS = PNL_RANGE_MS.week / 1000
const MONTH_SECONDS = PNL_RANGE_MS.month / 1000
// assumes blocks at least 2 s apart (2.4 s now); faster ones would cut the start
// off the month
const MONTH_MAX_BLOCKS = BigInt(MONTH_SECONDS / 2)

type ChainCache = {
  anchorTimes: Map<bigint, number>
  creationBlocks: Map<string, bigint>
  // full hour in unix seconds -> block
  hourBlocks: Map<number, bigint>
  pastPoints: Map<string, PnlHistoryPoint>
  oracles: Map<Hex, Hex>
}

const caches = new WeakMap<Evm, ChainCache>()
const cacheOf = (evm: Evm) => {
  let cache = caches.get(evm)
  if (!cache) {
    cache = {
      anchorTimes: new Map(),
      creationBlocks: new Map(),
      hourBlocks: new Map(),
      pastPoints: new Map(),
      oracles: new Map(),
    }
    caches.set(evm, cache)
  }
  return cache
}

type Anchor = { block: bigint; time: number }

const readAnchor = async (evm: Evm, block: bigint): Promise<Anchor> => {
  const { anchorTimes } = cacheOf(evm)
  let time = anchorTimes.get(block)
  if (time === undefined) {
    time = Number((await evm.getBlock({ blockNumber: block })).timestamp)
    anchorTimes.set(block, time)
  }
  return { block, time }
}

const findCreationBlock = async (evm: Evm, address: Hex, head: bigint) => {
  const { creationBlocks } = cacheOf(evm)
  const cached = creationBlocks.get(address)
  if (cached !== undefined) return cached
  // a fork such as lark starts its blocks over, with the factory already there;
  // it can reuse a mainnet position's address, so its blocks are not saved
  const isFork = head < LOOPER_FACTORY_DEPLOY_BLOCK
  const store = useLooperStore.getState()
  const saved = isFork ? undefined : store.creationBlocks[address]
  if (saved !== undefined) return BigInt(saved)
  let lo = isFork ? 0n : LOOPER_FACTORY_DEPLOY_BLOCK
  let hi = head
  while (lo < hi) {
    const mid = (lo + hi) / 2n
    const code = await evm.getCode({ address, blockNumber: mid })
    if (code && code !== "0x") hi = mid
    else lo = mid + 1n
  }
  creationBlocks.set(address, lo)
  if (!isFork) store.saveCreationBlock(address, Number(lo))
  return lo
}

/** Real block spacing varies, so a block can be minutes off its hour. */
const hourlyBlocks = (
  evm: Evm,
  lo: Anchor,
  hi: Anchor,
  isCharted: (hour: number) => boolean,
) => {
  const { hourBlocks } = cacheOf(evm)
  const blocks: bigint[] = []
  for (
    let hour = (Math.floor(lo.time / secondsInHour) + 1) * secondsInHour;
    hour <= hi.time;
    hour += secondsInHour
  ) {
    if (!isCharted(hour)) continue
    const block =
      hourBlocks.get(hour) ??
      lo.block +
        (BigInt(hour - lo.time) * (hi.block - lo.block)) /
          BigInt(hi.time - lo.time)
    hourBlocks.set(hour, block)
    blocks.push(block)
  }
  return blocks
}

const readOracle = async (evm: Evm, addressesProvider: Hex) => {
  const { oracles } = cacheOf(evm)
  let oracle = oracles.get(addressesProvider)
  if (!oracle) {
    oracle = await evm.readContract({
      address: addressesProvider,
      abi: AAVE_ORACLE_ABI,
      functionName: "getPriceOracle",
    })
    oracles.set(addressesProvider, oracle)
  }
  return oracle
}

/** Read in one tick so multicall makes them a single call. */
const readPoint = async (
  evm: Evm,
  { address, collateral, debt }: PositionRef,
  oracle: Hex,
  block: bigint,
): Promise<PnlHistoryPoint> => {
  const { pastPoints } = cacheOf(evm)
  const key = `${address}:${block}`
  const cached = pastPoints.get(key)
  if (cached) return cached
  const read = <F extends "nav" | "principal">(functionName: F) =>
    evm.readContract({
      address,
      abi: LOOPER_POSITION_ABI,
      functionName,
      blockNumber: block,
    })
  const readPrice = (asset: Hex) =>
    evm.readContract({
      address: oracle,
      abi: AAVE_ORACLE_ABI,
      functionName: "getAssetPrice",
      args: [asset],
      blockNumber: block,
    })
  const [time, nav, principal, price, debtPrice] = await Promise.all([
    evm.readContract({
      // the SDK's client always sets it
      address: evm.chain!.contracts!.multicall3!.address,
      abi: multicall3Abi,
      functionName: "getCurrentBlockTimestamp",
      blockNumber: block,
    }),
    read("nav"),
    read("principal"),
    readPrice(collateral),
    readPrice(debt),
  ])
  const point = { time: Number(time), block, nav, principal, price, debtPrice }
  pastPoints.set(key, point)
  return point
}

/** Misses changes that cancel out to the same base unit. */
const findPrincipalChanges = async (
  lo: PnlHistoryPoint,
  hi: PnlHistoryPoint,
  read: (block: bigint) => Promise<PnlHistoryPoint>,
): Promise<PnlHistoryPoint[]> => {
  if (lo.principal === hi.principal) return []
  if (hi.block - lo.block <= 1n) return [hi]
  const mid = await read((lo.block + hi.block) / 2n)
  const halves = await Promise.all([
    findPrincipalChanges(lo, mid, read),
    findPrincipalChanges(mid, hi, read),
  ])
  return halves.flat()
}

export const positionCostBasisQuery = (
  evm: Evm,
  position: PositionRef,
  principal: bigint,
  unit: CostUnit,
) =>
  queryOptions({
    queryKey: [
      LOOPER_QUERY_KEY_PREFIX,
      "costBasis",
      position.address,
      unit,
      principal.toString(),
    ],
    queryFn: async (): Promise<CostStep[]> => {
      const [{ number: head }, oracle] = await Promise.all([
        evm.getBlock(),
        readOracle(evm, position.addressesProvider),
      ])
      const read = (block: bigint) => readPoint(evm, position, oracle, block)
      const [creation, latest] = await Promise.all([
        findCreationBlock(evm, position.address, head).then(read),
        read(head),
      ])
      if (latest.principal !== principal)
        throw new Error("The position's principal has changed")

      return toCostSteps(
        [creation, ...(await findPrincipalChanges(creation, latest, read))],
        unit,
      )
    },
    staleTime: Infinity,
  })

export const positionPnlHistoryQuery = (evm: Evm, position: PositionRef) =>
  queryOptions({
    queryKey: [
      LOOPER_QUERY_KEY_PREFIX,
      "pnlHistory",
      position.address,
      Math.floor(Date.now() / millisecondsInHour),
    ],
    queryFn: async (): Promise<PnlHistory> => {
      const [latest, oracle] = await Promise.all([
        evm.getBlock(),
        readOracle(evm, position.addressesProvider),
      ])
      const head = { block: latest.number, time: Number(latest.timestamp) }
      const read = (block: bigint) => readPoint(evm, position, oracle, block)
      const creationBlock = await findCreationBlock(
        evm,
        position.address,
        head.block,
      )

      const monthBlock = head.block - MONTH_MAX_BLOCKS
      const isOlder = creationBlock < monthBlock
      const gridBlocks: bigint[] = []
      for (
        let block =
          ((isOlder ? monthBlock : creationBlock) / ANCHOR_INTERVAL + 1n) *
          ANCHOR_INTERVAL;
        block < head.block;
        block += ANCHOR_INTERVAL
      )
        gridBlocks.push(block)
      const [creation, ...grid] = await Promise.all([
        read(creationBlock),
        ...gridBlocks.map((block) => readAnchor(evm, block)),
      ])

      const monthStart = head.time - MONTH_SECONDS
      const weekStart = head.time - WEEK_SECONDS
      const isCharted = (hour: number) =>
        hour >= weekStart || (hour >= monthStart && hour % secondsInDay === 0)

      const anchors: Anchor[] = [...(isOlder ? [] : [creation]), ...grid, head]
      const hours = await Promise.all(
        anchors
          .slice(1)
          .flatMap((hi, i) => hourlyBlocks(evm, anchors[i]!, hi, isCharted))
          .filter((block) => block > creationBlock)
          .map(read),
      )
      return {
        creationBlock,
        creationTimestamp: creation.time,
        points: creation.time >= monthStart ? [creation, ...hours] : hours,
      }
    },
    staleTime: Infinity,
  })

const toRef = (
  { address, pair }: Pick<LooperPosition, "address" | "pair">,
  addressesProvider: Hex,
): PositionRef => ({
  address,
  collateral: pair.collateral,
  debt: pair.debt,
  addressesProvider,
})

export const usePositionPnlHistory = (position: LooperPosition) => {
  const { evm, isReady } = useRpcProvider()
  const { market } = useMoneyMarket()
  return useQuery({
    ...positionPnlHistoryQuery(
      evm,
      toRef(position, market.addresses.POOL_ADDRESSES_PROVIDER),
    ),
    enabled: isReady,
    placeholderData: keepPreviousData,
  })
}

export const usePositionCostBases = (
  positions: { position: LooperPosition; unit: CostUnit }[],
  enabled = true,
) => {
  const { evm, isReady } = useRpcProvider()
  const { market } = useMoneyMarket()
  return useQueries({
    queries: positions.map(({ position, unit }) => ({
      ...positionCostBasisQuery(
        evm,
        toRef(position, market.addresses.POOL_ADDRESSES_PROVIDER),
        position.principal,
        unit,
      ),
      enabled: isReady && enabled,
    })),
  })
}
