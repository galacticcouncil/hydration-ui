import { useMoneyMarket } from "@galacticcouncil/money-market/react"
import {
  keepPreviousData,
  queryOptions,
  useQueries,
  useQuery,
  type UseQueryResult,
} from "@tanstack/react-query"
import {
  millisecondsInHour,
  millisecondsInMinute,
  secondsInDay,
  secondsInHour,
} from "date-fns/constants"
import { mapValues, pick } from "remeda"
import { type Hex, multicall3Abi } from "viem"

import {
  AAVE_ORACLE_ABI,
  AAVE_WITHDRAW_EVENT,
  ERC20_TRANSFER_EVENT,
  Ladder,
  LOOPER_POSITION_ABI,
} from "@/modules/strategies/looper/config/abi"
import { LOOPER_QUERY_KEY_PREFIX } from "@/modules/strategies/looper/config/constants"
import {
  LOOPER_FACTORY_DEPLOY_BLOCK,
  type TradeSide,
} from "@/modules/strategies/looper/config/pairs"
import {
  type ClosedLooperPosition,
  type LooperPosition,
} from "@/modules/strategies/looper/hooks/useLooperPositions"
import { getEntryPrice } from "@/modules/strategies/looper/utils/entryPrice"
import { type PrincipalChange } from "@/modules/strategies/looper/utils/pnlBreakdown"
import {
  hasUnreadClose,
  PNL_RANGE_MS,
} from "@/modules/strategies/looper/utils/pnlHistory"
import { type TProviderContext, useRpcProvider } from "@/providers/rpcProvider"
import { type SavedClosedPosition, useLooperStore } from "@/states/looper"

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
  // swap intents submitted so far; it only grows, and not while closed
  nonce: bigint
}

/** A change of the principal; the one to zero comes with what the close paid. */
export type PrincipalStep = PnlHistoryPoint & {
  // base units of each asset
  payout?: { collateral: bigint; debt: bigint }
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

// mainnet ramps took 22 to 62 blocks
const RAMP_BLOCKS = 64n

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

// a fork such as lark starts its blocks over, with the factory already there; it
// can reuse a mainnet position's address, so nothing read from it is saved
const isForkAt = (head: bigint) => head < LOOPER_FACTORY_DEPLOY_BLOCK

const findCreationBlock = async (evm: Evm, address: Hex, head: bigint) => {
  const { creationBlocks } = cacheOf(evm)
  const cached = creationBlocks.get(address)
  if (cached !== undefined) return cached
  const isFork = isForkAt(head)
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
  const read = <F extends "nav" | "principal" | "nonce">(functionName: F) =>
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
  const [time, nav, principal, nonce, price, debtPrice] = await Promise.all([
    evm.readContract({
      // the SDK's client always sets it
      address: evm.chain!.contracts!.multicall3!.address,
      abi: multicall3Abi,
      functionName: "getCurrentBlockTimestamp",
      blockNumber: block,
    }),
    read("nav"),
    read("principal"),
    read("nonce"),
    readPrice(collateral),
    readPrice(debt),
  ])
  const point = {
    time: Number(time),
    block,
    nav,
    principal,
    price,
    debtPrice,
    nonce,
  }
  pastPoints.set(key, point)
  return point
}

/**
 * Between two blocks where the position is closed, a different nonce tells that it
 * was opened and closed again; one opened without a swap doesn't raise it. Changes
 * that cancel out to the same principal above zero are missed: every ramp and
 * rebalance raises the nonce too, and following them takes five times the reads.
 */
const findPrincipalChanges = async (
  lo: PnlHistoryPoint,
  hi: PnlHistoryPoint,
  read: (block: bigint) => Promise<PnlHistoryPoint>,
): Promise<PnlHistoryPoint[]> => {
  if (
    lo.principal === hi.principal &&
    (hi.principal > 0n || lo.nonce === hi.nonce)
  )
    return []
  if (hi.block - lo.block <= 1n) return [hi]
  const mid = await read((lo.block + hi.block) / 2n)
  const halves = await Promise.all([
    findPrincipalChanges(lo, mid, read),
    findPrincipalChanges(mid, hi, read),
  ])
  return halves.flat()
}

/** Creation and every change of the principal since, oldest first. */
const readPrincipalHistory = async (
  evm: Evm,
  position: PositionRef,
  principal: bigint,
) => {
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

  const changes = await findPrincipalChanges(creation, latest, read)
  return { changes: [creation, ...changes], head, read }
}

// each history takes some twenty reads in a row; a wallet with dozens of closed
// positions would otherwise crowd out what its open ones need
const CLOSE_LANES = 3
const closeLanes: Promise<unknown>[] = Array(CLOSE_LANES).fill(
  Promise.resolve(),
)
let nextLane = 0

const inCloseLane = <T>(read: () => Promise<T>): Promise<T> => {
  const lane = nextLane++ % CLOSE_LANES
  const turn = closeLanes[lane]!.then(read)
  closeLanes[lane] = turn.catch(() => undefined)
  return turn
}

/**
 * What a close paid, from its block's logs: state doesn't keep it. The contract
 * pays whoever holds the position's NFT. The fee refund and loose collateral sent
 * along are left out: neither is the position's result.
 */
const readClosePayout = async (
  evm: Evm,
  { address, collateral, debt }: PositionRef,
  pool: Hex,
  block: bigint,
) => {
  const range = { fromBlock: block, toBlock: block, strict: true } as const
  const [withdrawal] = await evm.getLogs({
    ...range,
    address: pool,
    event: AAVE_WITHDRAW_EVENT,
    args: { reserve: collateral, user: address },
  })
  if (!withdrawal) throw new Error("The close's withdrawal wasn't found")
  const leftovers = await evm.getLogs({
    ...range,
    address: debt,
    event: ERC20_TRANSFER_EVENT,
    args: { from: address, to: withdrawal.args.to },
  })
  return {
    collateral: withdrawal.args.amount,
    debt: leftovers.reduce((sum, { args }) => sum + args.value, 0n),
  }
}

/** The changes to zero with what each close paid. */
const addPayouts = (
  changes: PnlHistoryPoint[],
  readPayout: (block: bigint) => Promise<PrincipalStep["payout"]>,
): Promise<PrincipalStep[]> =>
  Promise.all(
    changes.map(async (change) =>
      // the contract lets a closed position be opened again, so there can be more
      // than one
      change.principal === 0n
        ? { ...change, payout: await readPayout(change.block) }
        : change,
    ),
  )

/** Every change of the principal, with the position settled before and after its swaps. */
const readPrincipalChanges = async (
  evm: Evm,
  position: PositionRef,
  principal: bigint,
): Promise<PrincipalChange[]> => {
  const { changes, head, read } = await readPrincipalHistory(
    evm,
    position,
    principal,
  )
  const readState = async (block: bigint) => {
    const readView = <F extends "leverage" | "ladder">(functionName: F) =>
      evm.readContract({
        address: position.address,
        abi: LOOPER_POSITION_ABI,
        functionName,
        blockNumber: block,
      })
    const [point, leverage, ladder] = await Promise.all([
      read(block),
      readView("leverage"),
      readView("ladder"),
    ])
    return { ...point, leverage, ladder }
  }
  type State = Awaited<ReturnType<typeof readState>>

  // looks ever further ahead: a paused ramp can end long after its deposit
  const readRamped = async (deposit: bigint, last: bigint) => {
    for (let wait = RAMP_BLOCKS; deposit + wait < last; wait *= 2n) {
      const state = await readState(deposit + wait)
      if (state.ladder !== Ladder.Ramp) return state
    }
    return readState(last)
  }
  // ever further back: the principal changes only once the unwind is done
  const readBeforeUnwind = async (withdrawal: bigint, previous: State) => {
    for (
      let wait = RAMP_BLOCKS;
      withdrawal - wait > previous.block;
      wait *= 2n
    ) {
      const state = await readState(withdrawal - wait)
      if (state.ladder !== Ladder.Unwind) return state
    }
    return previous
  }

  const steps = changes.map((change, i) => {
    const held = changes[i - 1]?.principal ?? 0n
    return { ...change, held, isDeposit: change.principal > held }
  })
  const after = await Promise.all(
    steps.map(({ block, isDeposit }, i) => {
      const next = changes[i + 1]
      return isDeposit
        ? readRamped(block, next ? next.block - 1n : head)
        : readState(block)
    }),
  )
  return Promise.all(
    steps.map(async ({ block, isDeposit, ...step }, i) => {
      const previous = after[i - 1]
      const readBefore = () => {
        if (!previous) return null
        return isDeposit
          ? readState(block - 1n)
          : readBeforeUnwind(block, previous)
      }
      return { ...step, before: await readBefore(), after: after[i]! }
    }),
  )
}

// a failed read, or a payout missing from it, is tried again
const retryUnread = ({
  state: { data },
}: {
  state: { data?: PrincipalStep[] }
}) => (data && !hasUnreadClose(data) ? false : millisecondsInMinute)

export const positionPrincipalHistoryQuery = (
  evm: Evm,
  position: PositionRef,
  pool: Hex,
  principal: bigint,
) =>
  queryOptions({
    queryKey: [
      LOOPER_QUERY_KEY_PREFIX,
      "principalHistory",
      position.address,
      principal.toString(),
    ],
    queryFn: async (): Promise<PrincipalStep[]> => {
      const { changes } = await readPrincipalHistory(evm, position, principal)
      return addPayouts(changes, (block) =>
        // only what was realized needs it, so the rest of the history stands
        readClosePayout(evm, position, pool, block).catch((error) => {
          console.error(`The payout at ${block} couldn't be read`, error)
          return undefined
        }),
      )
    },
    staleTime: Infinity,
    refetchInterval: retryUnread,
  })

type SavedStep = SavedClosedPosition["steps"][number]

const toSavedStep = ({ time, payout, ...step }: PrincipalStep): SavedStep => ({
  time,
  ...mapValues(step, String),
  ...(payout && { payout: mapValues(payout, String) }),
})

const fromSavedStep = ({
  time,
  payout,
  ...step
}: SavedStep): PrincipalStep => ({
  time,
  ...mapValues(step, BigInt),
  ...(payout && { payout: mapValues(payout, BigInt) }),
})

/**
 * The finished result of a closed position, once it was read. It holds while the
 * position's nonce is still the saved one.
 */
export const readSavedClose = async (evm: Evm, address: Hex) => {
  const saved = useLooperStore.getState().closedPositions[address]
  if (!saved || isForkAt(await evm.getBlockNumber())) return undefined
  const steps = saved.steps.map(fromSavedStep)
  return { pair: saved.pair, nonce: steps.at(-1)?.nonce, steps }
}

type CloseMarket = { POOL: Hex; POOL_ADDRESSES_PROVIDER: Hex }

/** Its principal changes, the ones to zero with what the close paid. */
const readClose = async (
  evm: Evm,
  position: PositionRef,
  pool: Hex,
): Promise<{ steps: PrincipalStep[]; head: bigint }> => {
  const { changes, head } = await readPrincipalHistory(evm, position, 0n)
  const steps = await addPayouts(changes, (block) =>
    readClosePayout(evm, position, pool, block),
  )
  return { steps, head }
}

export const positionCloseQuery = (
  evm: Evm,
  {
    address,
    pair,
    nonce,
  }: Pick<ClosedLooperPosition, "address" | "pair" | "nonce">,
  { POOL, POOL_ADDRESSES_PROVIDER }: CloseMarket,
) =>
  queryOptions({
    queryKey: [LOOPER_QUERY_KEY_PREFIX, "close", address, nonce.toString()],
    queryFn: async (): Promise<PrincipalStep[]> => {
      const saved = await readSavedClose(evm, address)
      if (saved?.nonce === nonce) return saved.steps
      const { steps, head } = await inCloseLane(() =>
        readClose(evm, toRef({ address, pair }, POOL_ADDRESSES_PROVIDER), POOL),
      )
      if (!isForkAt(head))
        useLooperStore.getState().saveClosedPosition(address, {
          pair: pick(pair, [
            "collateralAssetId",
            "debtAssetId",
            "collateral",
            "debt",
          ]),
          steps: steps.map(toSavedStep),
        })
      return steps
    },
    staleTime: Infinity,
    refetchInterval: retryUnread,
  })

export const positionEntryPriceQuery = (
  evm: Evm,
  position: PositionRef,
  {
    principal,
    ladder,
    leverage,
  }: Pick<LooperPosition, "principal" | "ladder" | "leverage">,
  side: TradeSide | null,
) =>
  queryOptions({
    queryKey: [
      LOOPER_QUERY_KEY_PREFIX,
      "entryPrice",
      position.address,
      side,
      principal.toString(),
      // a running ramp moves the price with each swap
      ladder === Ladder.Ramp ? leverage.toString() : null,
    ],
    queryFn: async (): Promise<number | null> => {
      if (!side) return null
      const changes = await readPrincipalChanges(evm, position, principal)
      return getEntryPrice(
        side,
        changes.flatMap(({ held, principal, ...change }) =>
          principal > held ? [{ ...change, amount: principal - held }] : [],
        ),
      )
    },
    staleTime: Infinity,
  })

/** Holds once the position is settled: a running ramp still moves its last state. */
export const positionPrincipalChangesQuery = (
  evm: Evm,
  position: PositionRef,
  principal: bigint,
) =>
  queryOptions({
    queryKey: [
      LOOPER_QUERY_KEY_PREFIX,
      "principalChanges",
      position.address,
      principal.toString(),
    ],
    queryFn: () => readPrincipalChanges(evm, position, principal),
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
  { address, pair }: Pick<ClosedLooperPosition, "address" | "pair">,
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

/**
 * Pending only until first answered: a query without data counts as pending again
 * on every retry. Module-level so useQueries memoizes it.
 */
export const toHistoryReads = (
  results: Pick<UseQueryResult<PrincipalStep[]>, "data" | "isFetched">[],
) => results.map(({ data, isFetched }) => ({ data, isPending: !isFetched }))

export const usePositionPrincipalHistories = (
  positions: LooperPosition[],
  enabled = true,
) => {
  const { evm, isReady } = useRpcProvider()
  const { market } = useMoneyMarket()
  return useQueries({
    queries: positions.map((position) => ({
      ...positionPrincipalHistoryQuery(
        evm,
        toRef(position, market.addresses.POOL_ADDRESSES_PROVIDER),
        market.addresses.POOL,
        position.principal,
      ),
      enabled: isReady && enabled,
    })),
    combine: toHistoryReads,
  })
}

/**
 * Saved results show at once; the rest are read from the chain only when `canRead`,
 * so that the open positions go first.
 */
export const useClosedPositionResults = (
  positions: ClosedLooperPosition[],
  { enabled, canRead }: { enabled: boolean; canRead: boolean },
) => {
  const { evm, isReady } = useRpcProvider()
  const { market } = useMoneyMarket()
  const saved = useLooperStore((s) => s.closedPositions)
  return useQueries({
    queries: positions.map((position) => ({
      ...positionCloseQuery(evm, position, market.addresses),
      enabled: isReady && enabled && (canRead || !!saved[position.address]),
    })),
    combine: toHistoryReads,
  })
}

/** Only a long or a short has one. */
export const usePositionEntryPrice = (
  position: LooperPosition,
  side: TradeSide | null,
) => {
  const { evm, isReady } = useRpcProvider()
  const { market } = useMoneyMarket()
  return useQuery({
    ...positionEntryPriceQuery(
      evm,
      toRef(position, market.addresses.POOL_ADDRESSES_PROVIDER),
      position,
      side,
    ),
    enabled: isReady && !!side,
    placeholderData: keepPreviousData,
  })
}

export const usePositionPrincipalChanges = (
  position: LooperPosition,
  enabled: boolean,
) => {
  const { evm, isReady } = useRpcProvider()
  const { market } = useMoneyMarket()
  return useQuery({
    ...positionPrincipalChangesQuery(
      evm,
      toRef(position, market.addresses.POOL_ADDRESSES_PROVIDER),
      position.principal,
    ),
    enabled: isReady && enabled,
  })
}
