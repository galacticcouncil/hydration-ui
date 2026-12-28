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
import { mapValues, pick, sortBy, unique } from "remeda"
import {
  createPublicClient,
  custom,
  erc20Abi,
  fallback,
  getAbiItem,
  type Hex,
  http,
  multicall3Abi,
  type PublicClient,
} from "viem"

import {
  AAVE_LIQUIDATION_EVENT,
  AAVE_ORACLE_ABI,
  DISTRIBUTOR_CLAIMS_ABI,
  Ladder,
  LOOPER_POSITION_ABI,
  SCALED_BALANCE_ABI,
  Stall,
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
import {
  type ActivityRow,
  isUnfinished,
  toActivityRows,
  toAmountUsd,
} from "@/modules/strategies/looper/utils/activity"
import {
  type BlockWindow,
  findChangedWindows,
  type StatePoint,
} from "@/modules/strategies/looper/utils/changedWindows"
import {
  type ClosePayout,
  getClosePayout,
} from "@/modules/strategies/looper/utils/closePayout"
import {
  type CounterPoint,
  type CounterStep,
  findCounterSteps,
} from "@/modules/strategies/looper/utils/counterSteps"
import { getEntryPrice } from "@/modules/strategies/looper/utils/entryPrice"
import { type PrincipalChange } from "@/modules/strategies/looper/utils/pnlBreakdown"
import {
  hasUnreadClose,
  PNL_RANGE_MS,
} from "@/modules/strategies/looper/utils/pnlHistory"
import {
  decodePositionEvents,
  type PositionEvent,
} from "@/modules/strategies/looper/utils/positionEvents"
import { isDebtStall } from "@/modules/strategies/looper/utils/stalledDebt"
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

type ScanPoint = PnlHistoryPoint & StatePoint

export type PrincipalStep = PnlHistoryPoint & {
  // base units of each asset
  payout?: { collateral: bigint; debt: bigint }
  // the debt asset sent to a stalled unwind, in collateral base units at this block
  topUp?: bigint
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
  eventScans: Map<Hex, { to: ScanPoint; events: PositionEvent[] }>
  logsClients: Map<boolean, PublicClient>
  claimScans: Map<string, { to: CounterPoint; claims: PrimeClaim[] }>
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
      eventScans: new Map(),
      logsClients: new Map(),
      claimScans: new Map(),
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

// getBlock's latest can be dozens of blocks behind on a load-balanced node, before a
// new position's creation; viem would cache the number for a few seconds
const readHead = (evm: Evm) => evm.getBlockNumber({ cacheTime: 0 })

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
  const hasCode = async (blockNumber: bigint) => {
    const code = await evm.getCode({ address, blockNumber })
    return !!code && code !== "0x"
  }
  while (lo < hi) {
    const mid = (lo + hi) / 2n
    if (await hasCode(mid)) hi = mid
    else lo = mid + 1n
  }
  // no block before the head had it, so the node may not have the position yet
  if (lo === head && !(await hasCode(head)))
    throw new Error(`The position isn't there at ${head}`)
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

// the Hydration RPC throttles above about two getLogs at a time
const LOGS_CONCURRENCY = 2
let logsRunning = 0
const logsQueue: (() => void)[] = []

const inLogsSlot = async <T>(read: () => Promise<T>): Promise<T> => {
  if (logsRunning >= LOGS_CONCURRENCY)
    await new Promise<void>((resolve) => logsQueue.push(resolve))
  logsRunning++
  try {
    return await read()
  } finally {
    logsRunning--
    logsQueue.shift()?.()
  }
}

// a fork gets no fallback: the public endpoints serve the main chain's logs
const logsClientOf = (evm: Evm, isFork: boolean) => {
  const { logsClients } = cacheOf(evm)
  let client = logsClients.get(isFork)
  if (!client) {
    const urls = isFork ? [] : (evm.chain?.rpcUrls.default.http ?? [])
    client = createPublicClient({
      chain: evm.chain,
      transport: fallback(
        [custom({ request: evm.request }), ...urls.map((url) => http(url))],
        { retryCount: 2 },
      ),
    })
    logsClients.set(isFork, client)
  }
  return client
}

const readWindowLogs = (
  client: PublicClient,
  address: Hex,
  { fromBlock, toBlock }: BlockWindow,
) => inLogsSlot(() => client.getLogs({ address, fromBlock, toBlock }))

const scanPositionEvents = async (evm: Evm, position: PositionRef) => {
  const { eventScans } = cacheOf(evm)
  const [head, oracle] = await Promise.all([
    readHead(evm),
    readOracle(evm, position.addressesProvider),
  ])
  const read = (block: bigint) => readPoint(evm, position, oracle, block)
  const readState = async (block: bigint): Promise<ScanPoint> => {
    const readView = <F extends "ladder" | "stalled">(functionName: F) =>
      evm.readContract({
        address: position.address,
        abi: LOOPER_POSITION_ABI,
        functionName,
        blockNumber: block,
      })
    const [point, ladder, stalled] = await Promise.all([
      read(block),
      readView("ladder"),
      readView("stalled"),
    ])
    return { ...point, ladder, stalled }
  }
  const scanned = eventScans.get(position.address)
  if (scanned && scanned.to.block >= head)
    return { events: scanned.events, latest: scanned.to, read }

  const isFork = isForkAt(head)
  const from: ScanPoint = scanned?.to ?? {
    time: 0,
    block: (await findCreationBlock(evm, position.address, head)) - 1n,
    nav: 0n,
    principal: 0n,
    price: 0n,
    debtPrice: 0n,
    nonce: 0n,
    ladder: Ladder.None,
    stalled: Stall.None,
  }
  const latest = await readState(head)
  const windows = await findChangedWindows(from, latest, readState)
  const client = logsClientOf(evm, isFork)
  const logs = await Promise.all(
    windows.map((window) => readWindowLogs(client, position.address, window)),
  )
  const events = [
    ...(scanned?.events ?? []),
    ...decodePositionEvents(logs.flat()),
  ]
  eventScans.set(position.address, { to: latest, events })
  return { events, latest, read }
}

// the only events that move the principal
const isPrincipalEvent = ({ eventName }: PositionEvent) =>
  eventName === "Deposited" ||
  eventName === "Withdrawn" ||
  eventName === "Closed"

/**
 * A stop for want of the debt asset leaves none of it in the position, so what it
 * holds before its next event was sent to it.
 * ponytail: misses a top-up in the same block as its Resume; read the transfers then.
 */
const findTopUps = async (
  evm: Evm,
  { address, debt }: PositionRef,
  events: PositionEvent[],
  head: bigint,
): Promise<CounterStep[]> => {
  const read = async (block: bigint): Promise<CounterPoint> => ({
    block,
    value: await evm.readContract({
      address: debt,
      abi: erc20Abi,
      functionName: "balanceOf",
      args: [address],
      blockNumber: block,
    }),
  })
  const topUps = await Promise.all(
    events.map(async (event, i) => {
      if (
        event.eventName !== "LadderStopped" ||
        !isDebtStall(event.args.reason)
      )
        return []
      const last = (events[i + 1]?.blockNumber ?? head + 1n) - 1n
      if (last < event.blockNumber) return []
      return findCounterSteps(
        { block: event.blockNumber - 1n, value: 0n },
        await read(last),
        read,
      )
    }),
  )
  return topUps.flat()
}

const readTopUps = async (
  evm: Evm,
  position: PositionRef,
  events: PositionEvent[],
  head: bigint,
  read: (block: bigint) => Promise<PnlHistoryPoint>,
) => {
  const topUps = await findTopUps(evm, position, events, head)
  if (!topUps.length) return []
  const readUnit = async (address: Hex) =>
    10n **
    BigInt(
      await evm.readContract({
        address,
        abi: erc20Abi,
        functionName: "decimals",
      }),
    )
  const [collateralUnit, debtUnit] = await Promise.all([
    readUnit(position.collateral),
    readUnit(position.debt),
  ])
  return Promise.all(
    topUps.map(async ({ block, amount }) => {
      const point = await read(block)
      const { price, debtPrice } = point
      if (!price || !debtPrice)
        throw new Error(`The top-up at ${block} has no price`)
      const topUp = (amount * debtPrice * collateralUnit) / (price * debtUnit)
      return { ...point, topUp }
    }),
  )
}

const readPrincipalHistory = async (
  evm: Evm,
  position: PositionRef,
  principal: bigint,
) => {
  const { events, latest, read } = await scanPositionEvents(evm, position)
  if (latest.principal !== principal)
    throw new Error("The position's principal has changed")
  const blocks = unique(
    events.filter(isPrincipalEvent).map(({ blockNumber }) => blockNumber),
  )
  const [changes, topUps] = await Promise.all([
    Promise.all(blocks.map(read)),
    readTopUps(evm, position, events, latest.block, read),
  ])
  return { changes, topUps, events, latest, read }
}

export type PrimeClaim = {
  block: bigint
  transactionHash: Hex
  // raw PRIME
  amount: bigint
}

// a claim can come after the close, and one tx can claim for several positions
const readPrimeClaims = async (
  evm: Evm,
  address: Hex,
  distributor: Hex,
  prime: Hex,
): Promise<PrimeClaim[]> => {
  const { claimScans } = cacheOf(evm)
  const key = `${distributor}:${address}`
  const head = await readHead(evm)
  const scanned = claimScans.get(key)
  if (scanned && scanned.to.block >= head) return scanned.claims

  const read = async (block: bigint): Promise<CounterPoint> => ({
    block,
    value: await evm.readContract({
      address: distributor,
      abi: DISTRIBUTOR_CLAIMS_ABI,
      functionName: "claimed",
      args: [address, prime],
      blockNumber: block,
    }),
  })
  const from = scanned?.to ?? {
    block: (await findCreationBlock(evm, address, head)) - 1n,
    value: 0n,
  }
  const latest = await read(head)
  const steps = await findCounterSteps(from, latest, read)
  const claims = await Promise.all(
    steps.map(async ({ block, amount }) => {
      const [log] = await evm.getLogs({
        address: distributor,
        event: getAbiItem({ abi: DISTRIBUTOR_CLAIMS_ABI, name: "Claimed" }),
        args: { account: address, reward: prime },
        fromBlock: block,
        toBlock: block,
      })
      if (!log) throw new Error(`The PRIME claim at ${block} wasn't found`)
      return { block, transactionHash: log.transactionHash, amount }
    }),
  )
  const all = [...(scanned?.claims ?? []), ...claims]
  claimScans.set(key, { to: latest, claims: all })
  return all
}

export type Liquidation = {
  block: bigint
  transactionHash: Hex
  // collateral base units
  amount: bigint
  // debt base units
  repaid: bigint
}

// about 4 minutes; swaps of a running ladder are closer together
const MIN_QUIET_BLOCKS = 100n

/**
 * The position lowers its debt only together with an event of its own, so in between
 * either a liquidation did, or someone who repaid it.
 * ponytail: misses one between two swaps of a running ladder; drop the minimum then.
 */
const findOutsideRepayments = async (
  evm: Evm,
  { address }: PositionRef,
  pool: Hex,
  events: PositionEvent[],
  head: bigint,
): Promise<{ block: bigint; liquidation?: Liquidation }[]> => {
  const quiet = events.flatMap(({ blockNumber: from }, i) => {
    const to = (events[i + 1]?.blockNumber ?? head + 1n) - 1n
    return to - from >= MIN_QUIET_BLOCKS ? [{ from, to }] : []
  })
  if (!quiet.length) return []
  const { variableDebt } = await evm.readContract({
    address,
    abi: LOOPER_POSITION_ABI,
    functionName: "params",
  })
  // interest doesn't change it, and negated it only grows, as a counter does
  const read = async (block: bigint): Promise<CounterPoint> => ({
    block,
    value: -(await evm.readContract({
      address: variableDebt,
      abi: SCALED_BALANCE_ABI,
      functionName: "scaledBalanceOf",
      args: [address],
      blockNumber: block,
    })),
  })
  const steps = await Promise.all(
    quiet.map(async ({ from, to }) =>
      findCounterSteps(...(await Promise.all([read(from), read(to)])), read),
    ),
  )
  return Promise.all(
    steps.flat().map(async ({ block }) => {
      const [log] = await evm.getLogs({
        address: pool,
        event: AAVE_LIQUIDATION_EVENT,
        args: { user: address },
        fromBlock: block,
        toBlock: block,
        strict: true,
      })
      return {
        block,
        liquidation: log && {
          block,
          transactionHash: log.transactionHash,
          amount: log.args.liquidatedCollateralAmount,
          repaid: log.args.debtToCover,
        },
      }
    }),
  )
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

// the contract's state doesn't keep what a close paid, only the receipt does
const readCloseReceipt = async (
  evm: Evm,
  { address, collateral, debt }: PositionRef,
  pool: Hex,
  hash: Hex,
): Promise<ClosePayout> => {
  const { logs } = await evm.getTransactionReceipt({ hash })
  return getClosePayout(logs, { pool, position: address, collateral, debt })
}

const readReceiptPayout = async (
  ...args: Parameters<typeof readCloseReceipt>
) => pick(await readCloseReceipt(...args), ["collateral", "debt"])

const toPrincipalSteps = async (
  {
    changes,
    topUps,
    events,
  }: {
    changes: PnlHistoryPoint[]
    topUps: PrincipalStep[]
    events: PositionEvent[]
  },
  readPayout: (hash: Hex) => Promise<PrincipalStep["payout"]>,
): Promise<PrincipalStep[]> => {
  const paid = await Promise.all(
    // the contract lets a closed position be opened again, so there can be more
    // than one
    changes.map(async (change) => {
      if (change.principal !== 0n) return change
      const emptied = events.findLast(
        (event) =>
          event.blockNumber === change.block &&
          (event.eventName === "Closed" || event.eventName === "Withdrawn"),
      )
      if (emptied?.eventName === "Withdrawn")
        return {
          ...change,
          payout: { collateral: emptied.args.paid, debt: 0n },
        }
      return {
        ...change,
        payout: emptied && (await readPayout(emptied.transactionHash)),
      }
    }),
  )
  return sortBy([...paid, ...topUps], ({ block }) => block)
}

const isLadderEnd = ({ eventName }: PositionEvent) =>
  eventName === "LadderCompleted" || eventName === "LadderStopped"

const readEntryChanges = async (
  evm: Evm,
  position: PositionRef,
  principal: bigint,
  // to also find the repayments from outside, which no deposit's price needs
  pool?: Hex,
): Promise<PrincipalChange[]> => {
  const { changes, topUps, events, latest, read } = await readPrincipalHistory(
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
  const steps = changes.map((change, i) => {
    const held = changes[i - 1]?.principal ?? 0n
    return { ...change, held, isDeposit: change.principal > held }
  })
  const after = await Promise.all(
    steps.map(({ block, isDeposit }, i) => {
      if (!isDeposit) return readState(block)
      const next = changes[i + 1]?.block ?? latest.block + 1n
      const request = events.find(
        (event) =>
          event.eventName === "WithdrawRequested" &&
          event.blockNumber > block &&
          event.blockNumber < next,
      )
      const last = (request?.blockNumber ?? next) - 1n
      const ramp = events.filter(
        ({ blockNumber }) => blockNumber >= block && blockNumber <= last,
      )
      // a ramp that stopped and was resumed ends again, maybe long after its deposit
      const end = ramp.findLastIndex(isLadderEnd)
      const isRunning = ramp
        .slice(end + 1)
        .some(({ eventName }) => eventName === "RungSubmitted")
      return readState((!isRunning && ramp[end]?.blockNumber) || last)
    }),
  )
  const entries = await Promise.all(
    steps.map(async ({ block, isDeposit, ...step }, i) => {
      const previous = after[i - 1]
      const readBefore = () => {
        if (!previous) return null
        if (isDeposit) return readState(block - 1n)
        // the contract changes the principal only once the unwind is done
        // and a stalled one can be requested again
        const request = events.find(
          (event) =>
            event.blockNumber > previous.block &&
            event.blockNumber <= block &&
            event.eventName === "WithdrawRequested",
        )
        return request ? readState(request.blockNumber - 1n) : previous
      }
      return {
        ...step,
        before: await readBefore(),
        after: after[i]!,
        topUps: topUps.filter(
          (topUp) =>
            topUp.block <= block && topUp.block > (changes[i - 1]?.block ?? 0n),
        ),
      }
    }),
  )
  if (!pool) return entries

  const repayments = await findOutsideRepayments(
    evm,
    position,
    pool,
    events,
    latest.block,
  )
  const outside = await Promise.all(
    repayments
      // one during a paused ramp or unwind is part of what that cost
      .filter(
        ({ block }) =>
          !entries.some(
            ({ before, after }) =>
              block > (before?.block ?? 0n) && block <= after.block,
          ),
      )
      .map(async ({ block, liquidation }) => {
        const [before, after] = await Promise.all([
          readState(block - 1n),
          readState(block),
        ])
        const { principal, price, debtPrice } = after
        return {
          held: principal,
          principal,
          price,
          debtPrice,
          before,
          after,
          repaidBy: liquidation
            ? ("liquidation" as const)
            : ("repayment" as const),
        }
      }),
  )
  return sortBy([...entries, ...outside], ({ after }) => after.block)
}

const retryUnread = ({
  state: { data },
}: {
  state: { data?: PrincipalStep[] }
}) => (data && !hasUnreadClose(data) ? false : millisecondsInMinute)

const retryFailed = ({ state: { data } }: { state: { data?: unknown } }) =>
  data === undefined ? millisecondsInMinute : false

const LADDER_REFETCH_MS = 15_000

export const positionPrincipalHistoryQuery = (
  evm: Evm,
  position: PositionRef,
  pool: Hex,
  principal: bigint,
  isUnwinding = false,
) =>
  queryOptions({
    queryKey: [
      LOOPER_QUERY_KEY_PREFIX,
      "principalHistory",
      position.address,
      principal.toString(),
    ],
    queryFn: async (): Promise<PrincipalStep[]> => {
      const history = await readPrincipalHistory(evm, position, principal)
      return toPrincipalSteps(history, (hash) =>
        readReceiptPayout(evm, position, pool, hash).catch((error) => {
          console.error(`The payout of ${hash} couldn't be read`, error)
          return undefined
        }),
      )
    },
    staleTime: Infinity,
    // a top-up of a stalled unwind leaves the principal, and so the key, as it was
    refetchInterval: isUnwinding ? LADDER_REFETCH_MS : retryUnread,
  })

type SavedStep = SavedClosedPosition["steps"][number]

const toSavedStep = ({
  time,
  payout,
  topUp,
  ...step
}: PrincipalStep): SavedStep => ({
  time,
  ...mapValues(step, String),
  ...(topUp && { topUp: topUp.toString() }),
  ...(payout && { payout: mapValues(payout, String) }),
})

const fromSavedStep = ({
  time,
  payout,
  topUp,
  ...step
}: SavedStep): PrincipalStep => ({
  time,
  ...mapValues(step, BigInt),
  ...(topUp && { topUp: BigInt(topUp) }),
  ...(payout && { payout: mapValues(payout, BigInt) }),
})

/** Holds only while the position's nonce is still the saved one. */
export const readSavedClose = async (evm: Evm, address: Hex) => {
  const saved = useLooperStore.getState().closedPositions[address]
  if (!saved || isForkAt(await evm.getBlockNumber())) return undefined
  const steps = saved.steps.map(fromSavedStep)
  return { pair: saved.pair, nonce: steps.at(-1)?.nonce, steps }
}

type CloseMarket = { POOL: Hex; POOL_ADDRESSES_PROVIDER: Hex }

const readClose = async (
  evm: Evm,
  position: PositionRef,
  pool: Hex,
): Promise<{ steps: PrincipalStep[]; head: bigint }> => {
  const history = await readPrincipalHistory(evm, position, 0n)
  const steps = await toPrincipalSteps(history, (hash) =>
    readReceiptPayout(evm, position, pool, hash),
  )
  if (!steps[0]?.principal)
    throw new Error("The deposit of a closed position wasn't found")
  return { steps, head: history.latest.block }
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

export type PositionActivityRow = ActivityRow & {
  // unix seconds
  time: number
  // at the block's price
  usd: number | null
}

type PrimeRewards = { distributor: Hex; prime: Hex; decimals: number }

const readPositionActivity = async (
  evm: Evm,
  position: PositionRef,
  pool: Hex,
  decimals: number,
  rewards: PrimeRewards | null,
): Promise<PositionActivityRow[]> => {
  const { events, latest, read } = await scanPositionEvents(evm, position)
  const [claims, repayments, oracle] = await Promise.all([
    rewards
      ? readPrimeClaims(
          evm,
          position.address,
          rewards.distributor,
          rewards.prime,
        )
      : [],
    findOutsideRepayments(evm, position, pool, events, latest.block),
    readOracle(evm, position.addressesProvider),
  ])
  const liquidations = repayments.flatMap(({ liquidation }) =>
    liquidation ? [liquidation] : [],
  )
  const payouts = await Promise.all(
    events
      .filter(({ eventName }) => eventName === "Closed")
      .map(
        async ({ transactionHash }) =>
          [
            transactionHash,
            await readCloseReceipt(evm, position, pool, transactionHash),
          ] as const,
      ),
  )
  // PRIME is also earned by positions that don't hold it
  const readPrimePrice = (prime: Hex, blockNumber: bigint) =>
    evm.readContract({
      address: oracle,
      abi: AAVE_ORACLE_ABI,
      functionName: "getAssetPrice",
      args: [prime],
      blockNumber,
    })
  return Promise.all(
    toActivityRows(events, claims, new Map(payouts), liquidations).map(
      async (row) => {
        if (row.type === "PrimeClaimed" && rewards) {
          const [{ time }, price] = await Promise.all([
            read(row.block),
            readPrimePrice(rewards.prime, row.block),
          ])
          return {
            ...row,
            time,
            usd: toAmountUsd(row.amount, rewards.decimals, price),
          }
        }
        const { time, price } = await read(row.block)
        return { ...row, time, usd: toAmountUsd(row.amount, decimals, price) }
      },
    ),
  )
}

/** @param decimals the collateral's */
export const positionActivityQuery = (
  evm: Evm,
  { address, pair }: Pick<ClosedLooperPosition, "address" | "pair">,
  { POOL, POOL_ADDRESSES_PROVIDER }: CloseMarket,
  decimals: number,
  rewards: PrimeRewards | null,
) =>
  queryOptions({
    queryKey: [LOOPER_QUERY_KEY_PREFIX, "activity", address],
    queryFn: () =>
      readPositionActivity(
        evm,
        toRef({ address, pair }, POOL_ADDRESSES_PROVIDER),
        POOL,
        decimals,
        rewards,
      ),
    staleTime: millisecondsInMinute,
    // a ladder finishes on its own, without a transaction from this app
    refetchInterval: ({ state: { data } }) =>
      data?.some(isUnfinished) ? LADDER_REFETCH_MS : false,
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
      const changes = await readEntryChanges(evm, position, principal)
      return getEntryPrice(
        side,
        changes.flatMap(({ held, principal, ...change }) =>
          principal > held ? [{ ...change, amount: principal - held }] : [],
        ),
      )
    },
    staleTime: Infinity,
    refetchInterval: retryFailed,
  })

/** For a settled position: a running ramp still moves its last state. */
export const positionPrincipalChangesQuery = (
  evm: Evm,
  position: PositionRef,
  pool: Hex,
  principal: bigint,
) =>
  queryOptions({
    queryKey: [
      LOOPER_QUERY_KEY_PREFIX,
      "principalChanges",
      position.address,
      principal.toString(),
    ],
    queryFn: () => readEntryChanges(evm, position, principal, pool),
    // a liquidation leaves the principal, and so the key, as it was
    staleTime: millisecondsInMinute,
    refetchInterval: retryFailed,
  })

export const positionPnlHistoryQuery = (
  evm: Evm,
  position: PositionRef,
  until?: bigint,
) =>
  queryOptions({
    queryKey: [
      LOOPER_QUERY_KEY_PREFIX,
      "pnlHistory",
      position.address,
      until?.toString() ?? Math.floor(Date.now() / millisecondsInHour),
    ],
    queryFn: async (): Promise<PnlHistory> => {
      const [latest, oracle] = await Promise.all([
        evm.getBlock({ blockNumber: until ?? (await readHead(evm)) }),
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
    refetchInterval: retryFailed,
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

export const usePositionPnlHistory = (
  position: Pick<ClosedLooperPosition, "address" | "pair">,
  // `until` is the block of the close
  { until, enabled = true }: { until?: bigint; enabled?: boolean } = {},
) => {
  const { evm, isReady } = useRpcProvider()
  const { market } = useMoneyMarket()
  return useQuery({
    ...positionPnlHistoryQuery(
      evm,
      toRef(position, market.addresses.POOL_ADDRESSES_PROVIDER),
      until,
    ),
    enabled: isReady && enabled,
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
        position.ladder === Ladder.Unwind,
      ),
      enabled: isReady && enabled,
    })),
    combine: toHistoryReads,
  })
}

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
      market.addresses.POOL,
      position.principal,
    ),
    enabled: isReady && enabled,
  })
}
