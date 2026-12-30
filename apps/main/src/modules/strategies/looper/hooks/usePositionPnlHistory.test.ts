import {
  environmentManager,
  QueryClient,
  QueryObserver,
} from "@tanstack/react-query"
import {
  encodeAbiParameters,
  encodeEventTopics,
  type Hex,
  hexToBigInt,
  pad,
  toHex,
} from "viem"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  AAVE_LIQUIDATION_EVENT,
  AAVE_WITHDRAW_EVENT,
  ERC20_TRANSFER_EVENT,
  Ladder,
  LOOPER_POSITION_ABI,
  Stall,
} from "@/modules/strategies/looper/config/abi"
import { LOOPER_FACTORY_DEPLOY_BLOCK } from "@/modules/strategies/looper/config/pairs"
import { type TProviderContext } from "@/providers/rpcProvider"

import {
  positionActivityQuery,
  positionCloseQuery,
  positionEntryPriceQuery,
  positionPnlHistoryQuery,
  positionPrincipalChangesQuery,
  positionPrincipalHistoryQuery,
  readSavedClose,
  toHistoryReads,
} from "./usePositionPnlHistory"

vi.mock("@/providers/rpcProvider", () => ({}))
vi.stubGlobal("window", {
  localStorage: {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
  },
})

const D = LOOPER_FACTORY_DEPLOY_BLOCK
const HOUR = 3600
// 2026-12-16T00:00:00Z
const DEC16 = 1_797_379_200

type Log = {
  block: bigint
  address: string
  event: "Withdraw" | "Transfer" | "LiquidationCall"
  args: Record<string, string | bigint | boolean>
}

const addressOf = (n: number) => pad(toHex(n), { size: 20 })

const txOf = (block: bigint) => pad(toHex(block), { size: 32 })

const EVENTS = {
  Withdraw: AAVE_WITHDRAW_EVENT,
  Transfer: ERC20_TRANSFER_EVENT,
  LiquidationCall: AAVE_LIQUIDATION_EVENT,
}

const toRpcLog = ({ block, address, event, args }: Log, logIndex: number) => {
  const abiItem = EVENTS[event]
  const data = (
    abiItem.inputs as readonly {
      name: string
      type: string
      indexed?: boolean
    }[]
  ).filter((input) => !input.indexed)
  return {
    address,
    topics: encodeEventTopics({
      abi: [abiItem],
      args,
    } as never) as Hex[],
    data: encodeAbiParameters(
      data,
      data.map(({ name }) => args[name]),
    ),
    blockNumber: block,
    logIndex,
    transactionHash: txOf(block),
  }
}

type State = {
  price: bigint
  debtPrice: bigint
  nav: bigint
  principal: bigint
  leverage?: bigint
  ladder?: Ladder
  nonce?: bigint
  stalled?: Stall
  // the debt asset it holds
  cash?: bigint
  scaledDebt?: bigint
}

const NOTHING: State = { price: 0n, debtPrice: 0n, nav: 0n, principal: 0n }

type PositionLog = { eventName: string; args?: Record<string, bigint> }

// none of the position's event inputs is indexed
const encodePositionLog = ({ eventName, args = {} }: PositionLog) => {
  const abiItem = LOOPER_POSITION_ABI.find(
    (item) => item.type === "event" && item.name === eventName,
  )!
  const inputs = abiItem.inputs as readonly { name: string; type: string }[]
  return {
    topics: encodeEventTopics({ abi: [abiItem] } as never) as Hex[],
    data: encodeAbiParameters(
      inputs,
      inputs.map(({ name }) => args[name]),
    ),
  }
}

const positionEventsAt = (before: State, after: State) => {
  const events: PositionLog[] = []
  if (after.ladder === Ladder.Unwind && before.ladder !== Ladder.Unwind)
    events.push({ eventName: "WithdrawRequested", args: { amount: 1n } })
  if (after.principal > before.principal)
    events.push({
      eventName: "Deposited",
      args: { amount: after.principal - before.principal },
    })
  else if (after.principal === 0n && before.principal > 0n)
    events.push({ eventName: "Closed" })
  else if (after.principal < before.principal)
    events.push({
      eventName: "Withdrawn",
      args: { requested: 1n, paid: before.principal - after.principal },
    })
  if (after.stalled && after.stalled !== before.stalled)
    events.push({
      eventName: "LadderStopped",
      args: { reason: BigInt(after.stalled), remainder: 0n },
    })
  if (before.ladder === Ladder.Ramp && after.ladder !== Ladder.Ramp)
    events.push({
      eventName: "LadderCompleted",
      args: { leverage: after.leverage ?? 0n },
    })
  return events.map(encodePositionLog)
}

const fakeChain = ({
  times,
  created,
  logs = [],
  values = (b: bigint) => ({
    price: b - D,
    debtPrice: 3n,
    nav: 2n * (b - D),
    principal: 7n,
  }),
  archive = true,
  first = D,
}: {
  times: number[]
  created: bigint
  logs?: Log[]
  values?: (b: bigint) => State
  archive?: boolean
  first?: bigint
}) => {
  const head = () => first + BigInt(times.length - 1)
  const at = (b: bigint | undefined) => b ?? head()
  const state = (b: bigint) => (b < created ? NOTHING : values(b))
  return {
    request: async ({
      params: [{ address, fromBlock, toBlock }],
    }: {
      params: [{ address: Hex; fromBlock: Hex; toBlock: Hex }]
    }) => {
      const logs = []
      for (
        let b = hexToBigInt(fromBlock);
        b <= hexToBigInt(toBlock) && b <= head();
        b++
      )
        for (const { topics, data } of positionEventsAt(
          state(b - 1n),
          state(b),
        ))
          logs.push({
            address,
            topics,
            data,
            blockNumber: toHex(b),
            logIndex: toHex(logs.length),
            transactionHash: txOf(b),
            transactionIndex: "0x0",
            blockHash: txOf(b),
            removed: false,
          })
      return logs
    },
    chain: {
      contracts: { multicall3: { address: "0xmulticall3" } },
      rpcUrls: { default: { http: [] } },
    },
    getBlock: async ({ blockNumber }: { blockNumber?: bigint } = {}) => ({
      number: at(blockNumber),
      timestamp: BigInt(times[Number(at(blockNumber) - first)]!),
    }),
    getBlockNumber: async () => head(),
    getLogs: async ({
      address,
      event,
      args = {},
      fromBlock,
      toBlock,
    }: {
      address: string
      event: { name: string }
      args?: Record<string, string>
      fromBlock: bigint
      toBlock: bigint
    }) =>
      logs
        .filter(
          (log) =>
            log.block >= fromBlock &&
            log.block <= toBlock &&
            log.address === address &&
            log.event === event.name &&
            Object.entries(args).every(
              ([key, value]) => log.args[key] === value,
            ),
        )
        .map(({ block, args }) => ({ transactionHash: txOf(block), args })),
    getTransactionReceipt: async ({ hash }: { hash: Hex }) => ({
      logs: logs.filter(({ block }) => txOf(block) === hash).map(toRpcLog),
    }),
    getCode: async ({ blockNumber }: { blockNumber?: bigint }) =>
      at(blockNumber) >= created ? "0x6080" : undefined,
    readContract: async ({
      functionName,
      args,
      blockNumber,
    }: {
      functionName:
        | "nav"
        | "principal"
        | "leverage"
        | "ladder"
        | "nonce"
        | "getAssetPrice"
        | "getPriceOracle"
        | "getCurrentBlockTimestamp"
        | "balanceOf"
        | "decimals"
        | "params"
        | "scaledBalanceOf"
      args?: unknown[]
      blockNumber?: bigint
    }) => {
      if (functionName === "getPriceOracle") return "0xoracle"
      if (functionName === "decimals") return 2
      if (functionName === "params") return { variableDebt: "0xvariabledebt" }
      const b = at(blockNumber)
      if (functionName === "getCurrentBlockTimestamp")
        return BigInt(times[Number(b - first)]!)
      if (b < created) throw new Error("execution reverted")
      if (!archive && b < head()) throw new Error("missing trie node")
      if (functionName === "getAssetPrice")
        return values(b)[args?.[0] === DEBT ? "debtPrice" : "price"]
      if (functionName === "nonce") return values(b).nonce ?? 0n
      if (functionName === "balanceOf") return values(b).cash ?? 0n
      if (functionName === "scaledBalanceOf") return values(b).scaledDebt ?? 0n
      return values(b)[functionName]
    },
  } as unknown as TProviderContext["evm"]
}

const blockTimes = (start: number, n: number, gaps: number[]) => {
  const times = [start]
  for (let i = 1; i < n; i++) times.push(times[i - 1]! + gaps[i % gaps.length]!)
  return times
}

const DEBT = addressOf(0xd0)
const POOL = addressOf(0xb001)

const position = (seed: bigint) =>
  ({
    address: `0x${(0xabc000n + seed).toString(16).padStart(40, "0")}`,
    collateral: addressOf(0xc0),
    debt: DEBT,
    addressesProvider: "0xad",
  }) as const

const principalHistory = async (
  evm: TProviderContext["evm"],
  principal: bigint,
  seed: bigint,
) => {
  const query = positionPrincipalHistoryQuery(
    evm,
    position(seed),
    POOL,
    principal,
  )
  if (typeof query.queryFn !== "function")
    throw new Error("Expected query function")
  return query.queryFn({} as never)
}

const history = async (
  evm: TProviderContext["evm"],
  seed = 0n,
  until?: bigint,
) => {
  const query = positionPnlHistoryQuery(evm, position(seed), until)
  if (typeof query.queryFn !== "function")
    throw new Error("Expected query function")
  return query.queryFn({} as never)
}

describe("Position created this hour", () => {
  it("gives only the creation point; the live point is the card's", async () => {
    const times = blockTimes(DEC16 + 3600, 1000, [3])
    const created = D + 400n
    const result = await history(fakeChain({ times, created }), 1n)
    expect(result.creationBlock).toBe(created)
    expect(result.creationTimestamp).toBe(DEC16 + 3600 + 1200)
    expect(result.points).toEqual([
      {
        time: DEC16 + 3600 + 1200,
        block: created,
        nav: 800n,
        principal: 7n,
        price: 400n,
        debtPrice: 3n,
        nonce: 0n,
      },
    ])
  })
})

describe("History of a closed position", () => {
  it("ends at the close, however long ago that was", async () => {
    const times = blockTimes(DEC16, 2000, [HOUR / 2])
    const created = D + 1n
    const until = D + 9n
    const { points } = await history(fakeChain({ times, created }), 901n, until)
    expect(points.map(({ block }) => block - D)).toEqual([1n, 2n, 4n, 6n, 8n])
  })
})

describe("Creation block", () => {
  const times = blockTimes(DEC16 + 3600, 1000, [3])

  it("is the first block with code", async () => {
    for (const [i, created] of [D + 1n, D + 637n, D + 998n].entries())
      expect(
        (await history(fakeChain({ times, created }), 10n + BigInt(i)))
          .creationBlock,
      ).toBe(created)
  })

  it("is found for a clone created at the factory's deploy block", async () => {
    expect(
      (await history(fakeChain({ times, created: D }), 20n)).creationBlock,
    ).toBe(D)
  })

  it("is found on a fork whose block numbers start over", async () => {
    const evm = fakeChain({ times, created: 400n, first: 0n })
    expect((await history(evm, 22n)).creationBlock).toBe(400n)
  })

  it("is not searched for again after a reload", async () => {
    const created = D + 637n
    await history(fakeChain({ times, created }), 23n)
    const reloaded = fakeChain({ times, created })
    const getCode = vi.spyOn(reloaded, "getCode")
    expect((await history(reloaded, 23n)).creationBlock).toBe(created)
    expect(getCode).not.toHaveBeenCalled()
  })

  it("on a fork is not taken from, or saved over, the main chain's", async () => {
    const main = fakeChain({ times, created: D + 637n })
    const fork = () => fakeChain({ times, created: 400n, first: 0n })
    expect((await history(fork(), 24n)).creationBlock).toBe(400n)
    expect((await history(main, 24n)).creationBlock).toBe(D + 637n)
    expect((await history(fork(), 24n)).creationBlock).toBe(400n)
  })

  it("is found through a node whose latest block is behind it", async () => {
    const created = D + 990n
    const evm = fakeChain({ times, created })
    const { getBlock } = evm
    evm.getBlock = (async (args?: { blockNumber?: bigint }) =>
      getBlock({ blockNumber: args?.blockNumber ?? D + 980n })) as never
    expect((await history(evm, 25n)).creationBlock).toBe(created)
  })

  it("is not guessed, or saved, while the node doesn't have the position", async () => {
    const created = D + 990n
    const behind = fakeChain({ times: times.slice(0, 980), created })
    await expect(history(behind, 26n)).rejects.toThrow("isn't there")
    const evm = fakeChain({ times, created })
    expect((await history(evm, 26n)).creationBlock).toBe(created)
  })

  it("is found for a clone created at head", async () => {
    const result = await history(fakeChain({ times, created: D + 999n }), 21n)
    expect(result.creationBlock).toBe(D + 999n)
    expect(result.points.map((p) => p.block)).toEqual([D + 999n])
  })
})

describe("Hourly points", () => {
  const times = blockTimes(DEC16 + 22 * HOUR, 45_000, [1, 7, 2, 13, 3])

  it("has a point at creation and near every full hour since, in order", async () => {
    const { points } = await history(fakeChain({ times, created: D }), 30n)
    const start = times[0]!
    const head = times.at(-1)!
    const hours = Array.from(
      { length: Math.floor((head - start) / HOUR) + 1 },
      (_, i) => start + i * HOUR,
    )
    expect(points).toHaveLength(hours.length)
    for (const [i, { time, block }] of points.entries()) {
      expect(Math.abs(time - hours[i]!)).toBeLessThan(60)
      expect(time).toBe(times[Number(block - D)])
    }
  })

  it("reads nav, principal, both prices and the nonce at each point's own block", async () => {
    const values = (b: bigint) => ({
      price: b * 2n,
      debtPrice: b * 4n,
      nav: b * 3n,
      principal: b + 5n,
      nonce: b * 6n,
    })
    const result = await history(fakeChain({ times, created: D, values }), 31n)
    for (const p of result.points)
      expect(p).toEqual({ time: p.time, block: p.block, ...values(p.block) })
  })

  it("stays in order, at real times, when blocks speed up", async () => {
    const slow = blockTimes(DEC16, 15_000, [6])
    const times = [...slow, ...blockTimes(slow.at(-1)! + 2, 45_000, [2])]
    const { points } = await history(fakeChain({ times, created: D }), 32n)
    for (const [i, { time, block }] of points.entries()) {
      expect(time).toBe(times[Number(block - D)])
      if (i > 0) expect(block).toBeGreaterThan(points[i - 1]!.block)
    }
  })

  it("never reads before creation when an hour falls right after it", async () => {
    // hour D+1001 is 1 s after creation, and the long gap that follows makes
    // the even-spacing estimate land on the creation block itself
    const times = [
      ...blockTimes(DEC16 + HOUR - 1 - 1000, 1001, [1]),
      DEC16 + HOUR + 600,
      DEC16 + HOUR + 1200,
    ]
    const created = D + 1000n
    const result = await history(fakeChain({ times, created }), 33n)
    expect(result.points.map(({ block }) => block)).toEqual([created])
  })

  it("reads only the new hour's point once another hour passes", async () => {
    const growing = times.slice(0, 30_000)
    const evm = fakeChain({ times: growing, created: D })
    const before = await history(evm, 34n)
    const calls = [
      vi.spyOn(evm, "getBlock"),
      vi.spyOn(evm, "getCode"),
      vi.spyOn(evm, "readContract"),
    ]
    growing.push(...times.slice(30_000, 30_000 + Math.ceil(HOUR / 5.2)))
    const after = await history(evm, 34n)

    expect(after.points.slice(0, -1)).toEqual(before.points)
    const [getBlock, getCode, readContract] = calls.map(
      (spy) => spy.mock.calls.length,
    )
    expect(getBlock).toBe(1)
    expect(getCode).toBe(0)
    expect(readContract).toBe(6)
  })
})

describe("A position older than a month", () => {
  // 40 days of 2.5 s blocks
  const times = blockTimes(DEC16 + 22 * HOUR, 1_382_400, [2, 3])
  const head = times.at(-1)!
  const DAY = 24 * HOUR

  it("has a point per hour of the last week and per day of the month before", async () => {
    const { points, creationTimestamp } = await history(
      fakeChain({ times, created: D }),
      50n,
    )
    expect(creationTimestamp).toBe(times[0])

    const hours = points.map(({ time }) => Math.round(time / HOUR) * HOUR)
    const expected: number[] = []
    for (
      let hour = Math.ceil((head - 30 * DAY) / HOUR) * HOUR;
      hour <= head;
      hour += HOUR
    )
      if (hour >= head - 7 * DAY || hour % DAY === 0) expected.push(hour)
    expect(hours).toEqual(expected)
  })

  it("costs no more to load as it ages", async () => {
    const calls = async (evm: TProviderContext["evm"], seed: bigint) => {
      const getBlock = vi.spyOn(evm, "getBlock")
      const { points } = await history(evm, seed)
      return getBlock.mock.calls.length + points.length
    }
    const month = times.slice(0, 1_382_400 - 6 * 34_560)
    expect(
      await calls(fakeChain({ times, created: D }), 51n),
    ).toBeLessThanOrEqual(
      (await calls(fakeChain({ times: month, created: D }), 52n)) + 5,
    )
  })
})

describe("Principal history", () => {
  // 40 days of 2.5 s blocks
  const times = blockTimes(DEC16, 1_382_400, [2, 3])
  const created = D + 1000n
  const values = (b: bigint) => ({
    price: b - D,
    debtPrice: 2n * (b - D),
    nav: 1n,
    principal:
      b < D + 5000n
        ? 100n
        : b < D + 5100n
          ? 150n
          : b < D + 1_200_000n
            ? 200n
            : 80n,
  })
  const evm = () => fakeChain({ times, created, values })

  it("has every deposit and withdrawal at its own block's prices, at any age", async () => {
    expect(await principalHistory(evm(), 80n, 60n)).toMatchObject([
      { block: created, principal: 100n, price: 1000n, debtPrice: 2000n },
      { block: D + 5000n, principal: 150n, price: 5000n, debtPrice: 10_000n },
      { block: D + 5100n, principal: 200n, price: 5100n, debtPrice: 10_200n },
      {
        block: D + 1_200_000n,
        principal: 80n,
        price: 1_200_000n,
        debtPrice: 2_400_000n,
      },
    ])
  })

  it("has a deposit and a withdrawal that cancel out, as the nonce tells", async () => {
    const [toppedUp, withdrawn] = [D + 300_000n, D + 900_000n]
    const chain = fakeChain({
      times,
      created,
      values: (b) => ({
        price: 1n,
        debtPrice: 1n,
        nav: 1n,
        principal: b >= toppedUp && b < withdrawn ? 150n : 100n,
        nonce: b < toppedUp ? 1n : b < withdrawn ? 2n : 3n,
      }),
    })
    expect(
      (await principalHistory(chain, 100n, 62n)).map(({ block, principal }) => [
        block,
        principal,
      ]),
    ).toEqual([
      [created, 100n],
      [toppedUp, 150n],
      [withdrawn, 100n],
    ])
  })

  it("fails rather than keep the history of another principal", async () => {
    await expect(principalHistory(evm(), 999n, 61n)).rejects.toThrow(
      "has changed",
    )
  })
})

describe("Entry price", () => {
  const times = blockTimes(DEC16, 40_000, [2, 3])
  const created = D + 1000n
  const toppedUp = D + 20_000n
  const ORACLE = 10n ** 8n
  const WAD = 10n ** 18n

  // 1 in at $40k and 3x; at $60k, where that is 1.8x, 0.1 more re-levers it all
  const chain = (rampBlocks: bigint, withdrawn = D + 1_000_000n) => {
    const phase = (
      from: bigint,
      price: bigint,
      nav: bigint,
      leverage: number,
      principal: bigint,
      ladder = Ladder.None,
    ) => ({
      from,
      price: price * ORACLE,
      debtPrice: ORACLE,
      nav,
      leverage: (BigInt(leverage * 1000) * WAD) / 1000n,
      principal,
      ladder,
    })
    const phases = [
      phase(created, 40_000n, 1_000_000n, 1, 1_000_000n, Ladder.Ramp),
      phase(created + rampBlocks, 40_000n, 1_000_000n, 3, 1_000_000n),
      phase(toppedUp - 1000n, 60_000n, 1_666_667n, 1.8, 1_000_000n),
      phase(toppedUp, 60_000n, 1_766_667n, 1.755, 1_100_000n, Ladder.Ramp),
      phase(toppedUp + rampBlocks, 60_000n, 1_766_667n, 3, 1_100_000n),
      phase(withdrawn, 60_000n, 883_333n, 3, 550_000n),
    ]
    return fakeChain({
      times,
      created,
      // each phase starts with a swap
      values: (b) => {
        const index = phases.findLastIndex(({ from }) => from <= b)
        return { ...phases[index]!, nonce: BigInt(index) }
      },
    })
  }

  const entryPrice = async (
    evm: TProviderContext["evm"],
    principal: bigint,
    seed: bigint,
  ) => {
    const query = positionEntryPriceQuery(
      evm,
      position(seed),
      { principal, ladder: Ladder.None, leverage: 3n * WAD },
      "long",
    )
    if (typeof query.queryFn !== "function")
      throw new Error("Expected query function")
    return query.queryFn({} as never)
  }

  // 3 bought at $40k and 2.3 at $60k
  const AVERAGE = 48_679

  it("reads each deposit's ramp once it is done", async () => {
    expect(await entryPrice(chain(40n), 1_100_000n, 70n)).toBeCloseTo(
      AVERAGE,
      -1,
    )
  })

  it("waits out a ramp that was paused for hours", async () => {
    expect(await entryPrice(chain(7000n), 1_100_000n, 71n)).toBeCloseTo(
      AVERAGE,
      -1,
    )
  })

  it("is not moved by a withdrawal", async () => {
    expect(
      await entryPrice(chain(40n, D + 30_000n), 550_000n, 72n),
    ).toBeCloseTo(AVERAGE, -1)
  })

  // 1 in at $100, stopped at 2x; the price is $120 when it is resumed to 3x
  const stoppedChain = (isResumed: boolean) => {
    const stop = { ladder: Ladder.Ramp, stalled: Stall.FeeBudgetLow }
    const phases = [
      { from: created, price: 100n, nav: 1_000_000n, leverage: WAD },
      {
        from: created + 40n,
        price: 100n,
        nav: 1_000_000n,
        leverage: 2n * WAD,
        ...stop,
      },
      {
        from: created + 5000n,
        price: 120n,
        nav: 1_166_667n,
        leverage: (12n * WAD) / 7n,
        ...stop,
      },
      ...(isResumed
        ? [
            {
              from: created + 6000n,
              price: 120n,
              nav: 1_166_667n,
              leverage: 3n * WAD,
              ladder: Ladder.None,
            },
          ]
        : []),
    ]
    return fakeChain({
      times,
      created,
      values: (b) => {
        const index = phases.findLastIndex(({ from }) => from <= b)
        const { price, ...phase } = phases[index]!
        return {
          ladder: Ladder.Ramp,
          ...phase,
          price: price * ORACLE,
          debtPrice: ORACLE,
          principal: 1_000_000n,
          nonce: BigInt(index),
        }
      },
    })
  }

  it("counts what a ramp bought after it stopped and was resumed", async () => {
    // 2 bought at $100 and 1.5 at $120
    expect(await entryPrice(stoppedChain(true), 1_000_000n, 74n)).toBeCloseTo(
      108.57,
      2,
    )
  })

  it("isn't moved by the price after a stop that is never resumed", async () => {
    expect(await entryPrice(stoppedChain(false), 1_000_000n, 75n)).toBeCloseTo(
      100,
      2,
    )
  })

  it("fails rather than keep the price of another principal", async () => {
    await expect(entryPrice(chain(40n), 999n, 73n)).rejects.toThrow(
      "has changed",
    )
  })
})

describe("Principal changes", () => {
  const times = blockTimes(DEC16, 40_000, [2, 3])
  const created = D + 1000n
  const withdrawn = D + 30_000n

  const chain = (unwindBlocks: bigint) =>
    fakeChain({
      times,
      created,
      values: (b) => ({
        price: 1n,
        debtPrice: 1n,
        nav: b - D,
        principal: b < withdrawn ? 100n : 50n,
        // the deposit's ramp swaps, and so does the withdrawal's unwind
        nonce: b < withdrawn - unwindBlocks ? 1n : 2n,
        leverage: 1n,
        ladder:
          b < created + 40n
            ? Ladder.Ramp
            : b >= withdrawn - unwindBlocks && b < withdrawn
              ? Ladder.Unwind
              : Ladder.None,
      }),
    })

  const read = async (unwindBlocks: bigint, seed: bigint) => {
    const query = positionPrincipalChangesQuery(
      chain(unwindBlocks),
      position(seed),
      POOL,
      50n,
    )
    if (typeof query.queryFn !== "function")
      throw new Error("Expected query function")
    return query.queryFn({} as never)
  }

  it("reads a withdrawal from before its request to the block that paid it", async () => {
    const [deposit, withdrawal] = await read(40n, 80n)
    expect(deposit).toMatchObject({ held: 0n, principal: 100n, before: null })
    expect(deposit!.after.nav).toBe(1040n)
    expect(withdrawal).toMatchObject({ held: 100n, principal: 50n })
    expect(withdrawal!.before!.nav).toBe(30_000n - 41n)
    expect(withdrawal!.after.nav).toBe(30_000n)
  })

  it("looks past an unwind that was paused for hours", async () => {
    const [, withdrawal] = await read(7000n, 81n)
    expect(withdrawal!.before!.nav).toBe(30_000n - 7001n)
  })

  it("has a liquidation and a repayment by someone else, but not what swaps repaid", async () => {
    const liquidated = D + 10_000n
    const repaid = D + 20_000n
    const { address } = position(83n)
    const query = positionPrincipalChangesQuery(
      fakeChain({
        times,
        created,
        values: (b) => ({
          price: 1n,
          debtPrice: 1n,
          nav: b - D,
          principal: b < withdrawn ? 100n : 50n,
          nonce: b < withdrawn - 40n ? 1n : 2n,
          leverage: 1n,
          ladder:
            b < created + 40n
              ? Ladder.Ramp
              : b >= withdrawn - 40n && b < withdrawn
                ? Ladder.Unwind
                : Ladder.None,
          scaledDebt:
            b < liquidated ? 90n : b < repaid ? 60n : b < withdrawn ? 50n : 20n,
        }),
        logs: [
          {
            block: liquidated,
            address: POOL,
            event: "LiquidationCall",
            args: {
              user: address,
              debtToCover: 30n,
              liquidatedCollateralAmount: 31n,
            },
          },
        ],
      }),
      position(83n),
      POOL,
      50n,
    )
    if (typeof query.queryFn !== "function")
      throw new Error("Expected query function")
    const changes = await query.queryFn({} as never)
    expect(changes.map(({ repaidBy }) => repaidBy)).toEqual([
      undefined,
      "liquidation",
      "repayment",
      undefined,
    ])
    expect(changes[1]).toMatchObject({
      held: 100n,
      principal: 100n,
      before: { nav: 9_999n },
      after: { nav: 10_000n },
    })
  })

  it("starts from the block before the request, even right after the deposit's ramp", async () => {
    const [deposit, withdrawal] = await read(28_900n, 82n)
    expect(deposit!.after.nav).toBe(1040n)
    expect(withdrawal!.before!.nav).toBe(1099n)
  })
})

describe("A closed position", () => {
  const times = blockTimes(DEC16, 40_000, [2, 3])
  const created = D + 1000n
  const closed = D + 30_000n
  const HOLDER = addressOf(0x40de)
  const COLLATERAL = addressOf(0xc0)
  const HDX = addressOf(0xfee)

  const values = (b: bigint) => ({
    price: b - D,
    debtPrice: 2n * (b - D),
    nav: b < closed ? 120n : 0n,
    principal: b < closed ? 100n : 0n,
    // the deposit's ramp swaps, and so does the close's unwind
    nonce: b < closed ? 1n : 2n,
  })

  const closedPosition = (seed: bigint, nonce = 2n) => ({
    address: position(seed).address,
    nonce,
    pair: {
      collateralAssetId: "15",
      debtAssetId: "5",
      collateral: COLLATERAL,
      debt: DEBT,
    } as const,
  })

  const closeLogs = (seed: bigint, block = closed) => {
    const from = position(seed).address
    const transfer = (address: string, to: string, value: bigint): Log => ({
      block,
      address,
      event: "Transfer",
      args: { from, to, value },
    })
    return {
      withdraw: {
        block,
        address: POOL,
        event: "Withdraw",
        args: { reserve: COLLATERAL, user: from, to: HOLDER, amount: 97n },
      } as Log,
      leftover: transfer(DEBT, HOLDER, 5n),
      repayment: transfer(DEBT, addressOf(0xa70c), 400n),
      looseCollateral: transfer(COLLATERAL, HOLDER, 30n),
      feeRefund: transfer(HDX, HOLDER, 60n),
    }
  }

  const readClose = async (evm: TProviderContext["evm"], seed: bigint) => {
    const query = positionCloseQuery(evm, closedPosition(seed), {
      POOL,
      POOL_ADDRESSES_PROVIDER: "0xad",
    })
    if (typeof query.queryFn !== "function")
      throw new Error("Expected query function")
    return query.queryFn({} as never)
  }

  it("was paid what the pool withdrew and the leftover its holder got", async () => {
    const evm = fakeChain({
      times,
      created,
      values,
      logs: Object.values(closeLogs(100n)),
    })
    expect(await readClose(evm, 100n)).toEqual([
      expect.objectContaining({ block: created, principal: 100n }),
      expect.objectContaining({
        block: closed,
        time: times[30_000],
        principal: 0n,
        price: 30_000n,
        debtPrice: 60_000n,
        payout: { collateral: 97n, debt: 5n },
      }),
    ])
  })

  it("can't be read, rather than counting as zero, when the pool's withdrawal is missing", async () => {
    const { withdraw, ...rest } = closeLogs(101n)
    const read = (logs: Log[]) =>
      readClose(fakeChain({ times, created, values, logs }), 101n)
    await expect(read(Object.values(rest))).rejects.toThrow("wasn't found")
    const other = {
      ...withdraw,
      args: { ...withdraw.args, user: addressOf(0xe15e) },
    }
    await expect(read([other])).rejects.toThrow("wasn't found")
  })

  it("has no leftover when the close paid only collateral", async () => {
    const { withdraw } = closeLogs(102n)
    const evm = fakeChain({ times, created, values, logs: [withdraw] })
    expect((await readClose(evm, 102n)).at(-1)?.payout).toEqual({
      collateral: 97n,
      debt: 0n,
    })
  })

  it("has every deposit made before the close, only the close with a payout", async () => {
    const toppedUp = D + 20_000n
    const evm = fakeChain({
      times,
      created,
      values: (b) => ({
        ...values(b),
        principal: b < toppedUp ? 100n : b < closed ? 150n : 0n,
      }),
      logs: Object.values(closeLogs(103n)),
    })
    expect(
      (await readClose(evm, 103n)).map(({ block, principal, payout }) => ({
        block,
        principal,
        payout,
      })),
    ).toEqual([
      { block: created, principal: 100n, payout: undefined },
      { block: toppedUp, principal: 150n, payout: undefined },
      {
        block: closed,
        principal: 0n,
        payout: { collateral: 97n, debt: 5n },
      },
    ])
  })

  it("has a payout for each close when it was opened again in between", async () => {
    const [firstClose, reopened] = [D + 10_000n, D + 18_000n]
    const evm = fakeChain({
      times,
      created,
      values: (b) => ({
        ...values(b),
        principal:
          b < firstClose ? 100n : b < reopened || b >= closed ? 0n : 40n,
      }),
      logs: [firstClose, closed].flatMap((block) =>
        Object.values(closeLogs(107n, block)),
      ),
    })
    const payout = { collateral: 97n, debt: 5n }
    expect(
      (await readClose(evm, 107n)).map(({ block, payout }) => [block, payout]),
    ).toEqual([
      [created, undefined],
      [firstClose, payout],
      [reopened, undefined],
      [closed, payout],
    ])
  })

  it("has a cycle whose two ends are both closed, as the nonce tells", async () => {
    // the search looks at D + 20,499 first, where it is closed as it is now
    const [firstClose, reopened, lastClose] = [
      D + 10_000n,
      D + 25_000n,
      D + 26_000n,
    ]
    const evm = fakeChain({
      times,
      created,
      values: (b) => ({
        ...values(b),
        principal:
          b < firstClose ? 100n : b < reopened || b >= lastClose ? 0n : 40n,
        nonce:
          b < firstClose ? 1n : b < reopened ? 2n : b < lastClose ? 3n : 4n,
      }),
      logs: [firstClose, lastClose].flatMap((block) =>
        Object.values(closeLogs(109n, block)),
      ),
    })
    expect(
      (await readClose(evm, 109n)).map(({ block, principal }) => [
        block,
        principal,
      ]),
    ).toEqual([
      [created, 100n],
      [firstClose, 0n],
      [reopened, 40n],
      [lastClose, 0n],
    ])
  })

  it("keeps what an earlier close paid once it is deposited into again", async () => {
    const [firstClose, reopened] = [D + 10_000n, D + 18_000n]
    const chain = (logs: Log[]) =>
      fakeChain({
        times,
        created,
        values: (b) => ({
          ...values(b),
          principal: b < firstClose ? 100n : b < reopened ? 0n : 40n,
        }),
        logs,
      })
    const payouts = async (logs: Log[]) =>
      (await principalHistory(chain(logs), 40n, 108n)).map(
        ({ block, principal, payout }) => [block, principal, payout],
      )
    const steps = (payout?: { collateral: bigint; debt: bigint }) => [
      [created, 100n, undefined],
      [firstClose, 0n, payout],
      [reopened, 40n, undefined],
    ]
    expect(await payouts([])).toEqual(steps())
    expect(await payouts(Object.values(closeLogs(108n, firstClose)))).toEqual(
      steps({ collateral: 97n, debt: 5n }),
    )
  })

  it("isn't read from the chain again after a reload", async () => {
    const chain = () =>
      fakeChain({
        times,
        created,
        values,
        logs: Object.values(closeLogs(104n)),
      })
    const first = await readClose(chain(), 104n)
    const reloaded = chain()
    const reads = (
      [
        "getBlock",
        "getCode",
        "getLogs",
        "getTransactionReceipt",
        "readContract",
      ] as const
    ).map((name) => vi.spyOn(reloaded, name))
    expect(await readClose(reloaded, 104n)).toEqual(first)
    expect(
      (await readSavedClose(reloaded, position(104n).address))?.pair,
    ).toEqual(closedPosition(104n).pair)
    for (const read of reads) expect(read).not.toHaveBeenCalled()
  })

  it("is read again once it was opened and closed since, as the nonce tells", async () => {
    const [firstClose, reopened, lastClose] = [
      D + 10_000n,
      D + 25_000n,
      D + 26_000n,
    ]
    const chain = (length: number) =>
      fakeChain({
        times: times.slice(0, length),
        created,
        values: (b) => ({
          ...values(b),
          principal:
            b < firstClose ? 100n : b < reopened || b >= lastClose ? 0n : 40n,
          nonce: b < firstClose ? 1n : b < reopened ? 2n : 4n,
        }),
        logs: [firstClose, lastClose].flatMap((block) =>
          Object.values(closeLogs(130n, block)),
        ),
      })
    const client = new QueryClient()
    const closes = async (evm: TProviderContext["evm"], nonce: bigint) => {
      const steps = await client.fetchQuery(
        positionCloseQuery(evm, closedPosition(130n, nonce), {
          POOL,
          POOL_ADDRESSES_PROVIDER: "0xad",
        }),
      )
      return steps.flatMap(({ block, payout }) => (payout ? [block] : []))
    }
    expect(await closes(chain(20_000), 2n)).toEqual([firstClose])
    expect(await closes(chain(40_000), 4n)).toEqual([firstClose, lastClose])
    client.clear()
    expect(await closes(chain(40_000), 4n)).toEqual([firstClose, lastClose])
  })

  it("on a fork is not taken from, or saved over, the main chain's", async () => {
    const main = () =>
      fakeChain({
        times,
        created,
        values,
        logs: Object.values(closeLogs(105n)),
      })
    const fork = () =>
      fakeChain({
        times,
        first: 0n,
        created: 400n,
        values: (b) => ({
          price: 1n,
          debtPrice: 1n,
          nav: 1n,
          principal: b < 900n ? 7n : 0n,
          nonce: b < 900n ? 1n : 2n,
        }),
        logs: Object.values(closeLogs(105n, 900n)),
      })
    const closeBlock = async (evm: TProviderContext["evm"]) =>
      (await readClose(evm, 105n)).at(-1)?.block
    expect(await closeBlock(fork())).toBe(900n)
    expect(await closeBlock(main())).toBe(closed)
    expect(await closeBlock(fork())).toBe(900n)
  })

  it("waits its turn among many, and one that fails doesn't hold up the rest", async () => {
    const seeds = Array.from({ length: 12 }, (_, i) => 110n + BigInt(i))
    const evm = fakeChain({
      times,
      created,
      values,
      logs: seeds.slice(1).flatMap((seed) => Object.values(closeLogs(seed))),
    })
    let reading = 0
    let most = 0
    const { getCode } = evm
    evm.getCode = async (args) => {
      most = Math.max(most, ++reading)
      const code = await getCode(args)
      reading--
      return code
    }
    const results = await Promise.allSettled(
      seeds.map((seed) => readClose(evm, seed)),
    )
    expect(most).toBe(3)
    expect(results.map(({ status }) => status)).toEqual([
      "rejected",
      ...Array(11).fill("fulfilled"),
    ])
  })

  it("isn't saved without a deposit, which an empty history would hide", async () => {
    const evm = fakeChain({
      times,
      created,
      values: (b) => ({ ...values(b), principal: 0n }),
    })
    await expect(readClose(evm, 129n)).rejects.toThrow("deposit")
    const { address } = position(129n)
    expect(await readSavedClose(evm, address)).toBeUndefined()
  })

  it("isn't saved when its payout couldn't be read", async () => {
    const chain = (logs: Log[]) => fakeChain({ times, created, values, logs })
    await expect(readClose(chain([]), 106n)).rejects.toThrow("wasn't found")
    const complete = chain(Object.values(closeLogs(106n)))
    expect((await readClose(complete, 106n)).at(-1)?.payout).toEqual({
      collateral: 97n,
      debt: 5n,
    })
  })
})

describe("A top-up of a stalled unwind", () => {
  const times = blockTimes(DEC16, 10_000, [3])
  const created = D + 1000n
  const requested = D + 4000n
  const stopped = D + 4100n
  const sent = D + 5000n
  const sentAgain = D + 5200n
  const resumed = D + 6000n

  // each 100 of the debt asset is worth 50 of the collateral
  const chain = ({
    left,
    length = 10_000,
    logs,
  }: {
    left: bigint
    length?: number
    logs?: Log[]
  }) =>
    fakeChain({
      times: times.slice(0, length),
      created,
      logs,
      values: (b) => {
        const isStalled = b >= stopped && b < resumed
        const cash = !isStalled || b < sent ? 0n : b < sentAgain ? 100n : 140n
        return {
          price: 2n,
          debtPrice: 1n,
          leverage: 1n,
          nav: b < resumed ? 200n + cash / 2n : left,
          principal: b < resumed ? 100n : left,
          nonce: b < requested ? 1n : b < resumed ? 2n : 3n,
          ladder: b >= requested && b < resumed ? Ladder.Unwind : Ladder.None,
          stalled: isStalled ? Stall.TailUnfunded : Stall.None,
          cash,
        }
      },
    })
  const topUpsOf = (steps: { block: bigint; topUp?: bigint }[]) =>
    steps.map(({ block, topUp }) => [block, topUp])
  const TOP_UPS = [
    [sent, 50n],
    [sentAgain, 20n],
  ]

  it("is in the history before Resume is pressed, and after", async () => {
    expect(
      topUpsOf(
        await principalHistory(chain({ left: 60n, length: 5500 }), 100n, 400n),
      ),
    ).toEqual([[created, undefined], ...TOP_UPS])
    expect(
      topUpsOf(await principalHistory(chain({ left: 60n }), 60n, 401n)),
    ).toEqual([[created, undefined], ...TOP_UPS, [resumed, undefined]])
  })

  it("is part of the withdrawal it finished", async () => {
    const query = positionPrincipalChangesQuery(
      chain({ left: 60n }),
      position(402n),
      POOL,
      60n,
    )
    if (typeof query.queryFn !== "function")
      throw new Error("Expected query function")
    const [deposit, withdrawal] = await query.queryFn({} as never)
    expect(deposit!.topUps).toEqual([])
    expect(topUpsOf(withdrawal!.topUps as never)).toEqual(TOP_UPS)
  })

  it("is kept with a close, and read back after a reload", async () => {
    const { address } = position(403n)
    const query = (evm: TProviderContext["evm"]) =>
      new QueryClient().fetchQuery(
        positionCloseQuery(
          evm,
          {
            address,
            nonce: 3n,
            pair: {
              collateralAssetId: "15",
              debtAssetId: "5",
              collateral: addressOf(0xc0),
              debt: DEBT,
            },
          },
          { POOL, POOL_ADDRESSES_PROVIDER: "0xad" },
        ),
      )
    const evm = chain({
      left: 0n,
      logs: [
        {
          block: resumed,
          address: POOL,
          event: "Withdraw",
          args: {
            reserve: addressOf(0xc0),
            user: address,
            to: addressOf(0x40),
            amount: 270n,
          },
        },
      ],
    })
    const steps = await query(evm)
    expect(topUpsOf(steps)).toEqual([
      [created, undefined],
      ...TOP_UPS,
      [resumed, undefined],
    ])
    const getCode = vi.spyOn(evm, "getCode")
    expect(await query(evm)).toEqual(steps)
    expect(getCode).not.toHaveBeenCalled()
  })
})

describe("Activity", () => {
  const times = blockTimes(DEC16, 6000, [2, 3])
  const created = D + 1000n
  const completed = D + 5500n
  const values = (b: bigint) => ({
    price: b < completed ? 200_000_000n : 300_000_000n,
    debtPrice: 1n,
    nav: 1n,
    principal: 150n,
    leverage: 3n,
    ladder: b < completed ? Ladder.Ramp : Ladder.None,
    // the last fill completes the ramp without another swap
    nonce: 1n,
  })

  const readActivity = async (evm: TProviderContext["evm"], seed: bigint) => {
    const query = positionActivityQuery(
      evm,
      {
        address: position(seed).address,
        pair: {
          collateralAssetId: "15",
          debtAssetId: "5",
          collateral: addressOf(0xc0),
          debt: DEBT,
        },
      },
      { POOL, POOL_ADDRESSES_PROVIDER: "0xad" },
      2,
      null,
    )
    if (typeof query.queryFn !== "function")
      throw new Error("Expected query function")
    return query.queryFn({} as never)
  }

  it("has each row's time and its USD value at that block", async () => {
    expect(
      await readActivity(fakeChain({ times, created, values }), 300n),
    ).toEqual([
      {
        type: "Opened",
        block: created,
        transactionHash: txOf(created),
        amount: 150n,
        building: false,
        leverage: 3n,
        time: times[1000],
        usd: 3,
      },
    ])
  })

  it("has a liquidation, with what it took and repaid", async () => {
    const liquidated = D + 5800n
    const evm = fakeChain({
      times,
      created,
      values: (b) => ({ ...values(b), scaledDebt: b < liquidated ? 90n : 60n }),
      logs: [
        {
          block: liquidated,
          address: POOL,
          event: "LiquidationCall",
          args: {
            user: position(302n).address,
            debtToCover: 30n,
            liquidatedCollateralAmount: 50n,
          },
        },
      ],
    })
    expect((await readActivity(evm, 302n))[0]).toEqual({
      type: "Liquidated",
      block: liquidated,
      transactionHash: txOf(liquidated),
      amount: 50n,
      repaid: 30n,
      time: times[5800],
      usd: 1.5,
    })
  })

  it("sees a ramp complete between two reads, though the nonce stays", async () => {
    const growing = times.slice(0, 5000)
    const evm = fakeChain({ times: growing, created, values })
    expect(await readActivity(evm, 301n)).toMatchObject([{ building: true }])
    growing.push(...times.slice(5000))
    expect(await readActivity(evm, 301n)).toMatchObject([
      { building: false, leverage: 3n },
    ])
  })
})

describe("A read that failed", () => {
  const times = blockTimes(DEC16, 2000, [3])
  const closed = D + 1000n
  const { address, collateral, debt } = position(140n)

  beforeEach(() => {
    vi.useFakeTimers()
    // the window is stubbed too late to tell that this is a browser
    environmentManager.setIsServer(() => false)
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it.each([
    {
      name: "an open position",
      principal: 7n,
      changes: 1,
      toQuery: (evm: TProviderContext["evm"]) =>
        positionPrincipalHistoryQuery(evm, position(140n), POOL, 7n),
    },
    {
      name: "a closed position",
      principal: 0n,
      changes: 2,
      toQuery: (evm: TProviderContext["evm"]) =>
        positionCloseQuery(
          evm,
          {
            address,
            nonce: 0n,
            pair: {
              collateralAssetId: "15",
              debtAssetId: "5",
              collateral,
              debt,
            },
          },
          { POOL, POOL_ADDRESSES_PROVIDER: "0xad" },
        ),
    },
  ])(
    "of $name is made again every minute, without looking like the first",
    async ({ principal, changes, toQuery }) => {
      const evm = fakeChain({
        times,
        created: D,
        values: (b) => ({
          price: 1n,
          debtPrice: 1n,
          nav: 7n,
          principal: b < closed ? 7n : principal,
          nonce: b < closed ? 1n : 2n,
        }),
        logs: [
          {
            block: closed,
            address: POOL,
            event: "Withdraw",
            args: {
              reserve: collateral,
              user: address,
              to: addressOf(0x40),
              amount: 7n,
            },
          },
        ],
      })
      const getHead = vi
        .spyOn(evm, "getBlockNumber")
        .mockRejectedValue(new Error("timed out"))
      const observer = new QueryObserver(new QueryClient(), toQuery(evm))
      const read = () => toHistoryReads([observer.getCurrentResult()])[0]!
      const isPending: boolean[] = []
      const stop = observer.subscribe(() => isPending.push(read().isPending))

      // with the query's own retries
      await vi.advanceTimersByTimeAsync(10_000)
      expect(isPending).toContain(true)
      expect(read()).toEqual({ data: undefined, isPending: false })

      isPending.length = 0
      getHead.mockClear()
      await vi.advanceTimersByTimeAsync(120_000)
      expect(getHead).toHaveBeenCalled()
      expect(isPending).not.toContain(true)

      getHead.mockRestore()
      await vi.advanceTimersByTimeAsync(60_000)
      expect(read().data).toHaveLength(changes)
      expect(isPending).not.toContain(true)
      stop()
    },
  )
})

it("fails, rather than charting zeros, when the RPC does not serve past state", async () => {
  const times = blockTimes(DEC16 + 22 * 3600, 60_000, [3])
  await expect(
    history(fakeChain({ times, created: D, archive: false }), 40n),
  ).rejects.toThrow("missing trie node")
})
