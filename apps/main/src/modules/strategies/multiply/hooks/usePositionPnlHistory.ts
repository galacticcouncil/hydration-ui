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
} from "@/modules/strategies/multiply/config/abi"
import { MULTIPLY_QUERY_KEY_PREFIX } from "@/modules/strategies/multiply/config/constants"
import { LOOPER_FACTORY_DEPLOY_BLOCK } from "@/modules/strategies/multiply/config/pairs"
import { type MultiplyPosition } from "@/modules/strategies/multiply/hooks/useMultiplyPositions"
import {
  type CostStep,
  PNL_RANGE_MS,
  toCostSteps,
} from "@/modules/strategies/multiply/utils/pnlHistory"
import { type TProviderContext, useRpcProvider } from "@/providers/rpcProvider"

type Evm = TProviderContext["evm"]

type PositionRef = {
  address: Hex
  collateral: Hex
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
  // the collateral's USD price at the Aave oracle, which `nav` is valued at
  price: bigint
}

/**
 * A position's past hours. The point at `now` is not here: it is the live
 * figures the positions card already reads.
 */
export type PnlHistory = {
  creationBlock: bigint
  // unix seconds
  creationTimestamp: number
  // one per UTC hour of the last week and per UTC day of the last month, after
  // the creation point when that is within the month; ascending
  points: PnlHistoryPoint[]
}

// Hours are estimated between blocks this far apart, about two a day: points
// then land within minutes of their hour for few extra calls.
const ANCHOR_INTERVAL = 20_000n

const WEEK_SECONDS = PNL_RANGE_MS.week / 1000
const MONTH_SECONDS = PNL_RANGE_MS.month / 1000
// ponytail: assumes blocks at least 2 s apart (2.4 s now); faster ones would cut
// the start off the month, so lower this if the chain speeds up
const MONTH_MAX_BLOCKS = BigInt(MONTH_SECONDS / 2)

type ChainCache = {
  // anchor block -> its timestamp
  anchorTimes: Map<bigint, number>
  creationBlocks: Map<string, bigint>
  // full hour (unix seconds) -> the block estimated for it; kept so a moving
  // head does not shift past points and have them read again
  hourBlocks: Map<number, bigint>
  // `${address}:${block}` -> the position's figures at that block
  pastPoints: Map<string, PnlHistoryPoint>
  // addresses provider -> its price oracle
  oracles: Map<Hex, Hex>
}

// None of these change once known, so they live as long as the client: a
// switch of RPC (and so maybe of chain) starts afresh.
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

/** The first block where the clone has code: a binary search on getCode. */
const findCreationBlock = async (evm: Evm, address: Hex, head: bigint) => {
  const { creationBlocks } = cacheOf(evm)
  const cached = creationBlocks.get(address)
  if (cached !== undefined) return cached
  // a fork such as lark starts its blocks over, with the factory already there
  let lo = head < LOOPER_FACTORY_DEPLOY_BLOCK ? 0n : LOOPER_FACTORY_DEPLOY_BLOCK
  let hi = head
  while (lo < hi) {
    const mid = (lo + hi) / 2n
    const code = await evm.getCode({ address, blockNumber: mid })
    if (code && code !== "0x") hi = mid
    else lo = mid + 1n
  }
  creationBlocks.set(address, lo)
  return lo
}

/**
 * A block near each full hour after `lo`, up to `hi`, that `isCharted`, as if
 * blocks between them were evenly spaced. They are not quite, so a block can be
 * minutes off its hour: chart it at its own timestamp.
 */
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

/**
 * The block's time, nav, principal and collateral price at one past block, in
 * one tick so multicall makes them a single call. Past state never changes, so
 * it is cached.
 */
const readPoint = async (
  evm: Evm,
  { address, collateral }: PositionRef,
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
  const [time, nav, principal, price] = await Promise.all([
    evm.readContract({
      // the SDK's client always sets it
      address: evm.chain!.contracts!.multicall3!.address,
      abi: multicall3Abi,
      functionName: "getCurrentBlockTimestamp",
      blockNumber: block,
    }),
    read("nav"),
    read("principal"),
    evm.readContract({
      address: oracle,
      abi: AAVE_ORACLE_ABI,
      functionName: "getAssetPrice",
      args: [collateral],
      blockNumber: block,
    }),
  ])
  const point = { time: Number(time), block, nav, principal, price }
  pastPoints.set(key, point)
  return point
}

/**
 * The first point of each new `principal` after `lo`, up to `hi`: a binary
 * search, as only a deposit or a withdrawal moves it.
 */
// ponytail: misses changes that cancel out to the very base unit; an indexer of
// the position's Deposited events replaces the search if that ever happens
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

/**
 * A position's USD cost basis since creation, each deposit at the price of its
 * own block. `principal` is the position's current one: a new deposit or
 * withdrawal changes the key.
 */
export const positionCostBasisQuery = (
  evm: Evm,
  position: PositionRef,
  principal: bigint,
) =>
  queryOptions({
    queryKey: [
      MULTIPLY_QUERY_KEY_PREFIX,
      "costBasis",
      position.address,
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
      // kept forever under this principal, so never store another one's cost
      if (latest.principal !== principal)
        throw new Error("The position's principal has changed")

      return toCostSteps([
        creation,
        ...(await findPrincipalChanges(creation, latest, read)),
      ])
    },
    staleTime: Infinity,
  })

export const positionPnlHistoryQuery = (evm: Evm, position: PositionRef) =>
  queryOptions({
    // the hour in the key adds the hour just passed
    queryKey: [
      MULTIPLY_QUERY_KEY_PREFIX,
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

      // the anchors start with the month, or at creation if that came later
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
          // an hour right after creation can be estimated at or before it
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
  { address, pair }: Pick<MultiplyPosition, "address" | "pair">,
  addressesProvider: Hex,
): PositionRef => ({ address, collateral: pair.collateral, addressesProvider })

export const usePositionPnlHistory = (position: MultiplyPosition) => {
  const { evm, isReady } = useRpcProvider()
  const { market } = useMoneyMarket()
  return useQuery({
    ...positionPnlHistoryQuery(
      evm,
      toRef(position, market.addresses.POOL_ADDRESSES_PROVIDER),
    ),
    enabled: isReady,
    // keep the line up while a new hour's point loads
    placeholderData: keepPreviousData,
  })
}

/** The cost basis of each position, in order; idle unless `enabled`. */
export const usePositionCostBases = (
  positions: MultiplyPosition[],
  enabled = true,
) => {
  const { evm, isReady } = useRpcProvider()
  const { market } = useMoneyMarket()
  return useQueries({
    queries: positions.map((position) => ({
      ...positionCostBasisQuery(
        evm,
        toRef(position, market.addresses.POOL_ADDRESSES_PROVIDER),
        position.principal,
      ),
      enabled: isReady && enabled,
    })),
  })
}
