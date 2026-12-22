import { describe, expect, it, vi } from "vitest"

import { LOOPER_FACTORY_DEPLOY_BLOCK } from "@/modules/strategies/looper/config/pairs"
import { type CostUnit } from "@/modules/strategies/looper/utils/pnlHistory"
import { type TProviderContext } from "@/providers/rpcProvider"

import {
  positionCostBasisQuery,
  positionPnlHistoryQuery,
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

const fakeChain = ({
  times,
  created,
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
  values?: (b: bigint) => {
    price: bigint
    debtPrice: bigint
    nav: bigint
    principal: bigint
  }
  archive?: boolean
  first?: bigint
}) => {
  const head = () => first + BigInt(times.length - 1)
  const at = (b: bigint | undefined) => b ?? head()
  return {
    chain: { contracts: { multicall3: { address: "0xmulticall3" } } },
    getBlock: async ({ blockNumber }: { blockNumber?: bigint } = {}) => ({
      number: at(blockNumber),
      timestamp: BigInt(times[Number(at(blockNumber) - first)]!),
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
        | "getAssetPrice"
        | "getPriceOracle"
        | "getCurrentBlockTimestamp"
      args?: unknown[]
      blockNumber?: bigint
    }) => {
      if (functionName === "getPriceOracle") return "0xoracle"
      const b = at(blockNumber)
      if (functionName === "getCurrentBlockTimestamp")
        return BigInt(times[Number(b - first)]!)
      if (b < created) throw new Error("execution reverted")
      if (!archive && b < head()) throw new Error("missing trie node")
      if (functionName === "getAssetPrice")
        return values(b)[args?.[0] === DEBT ? "debtPrice" : "price"]
      return values(b)[functionName]
    },
  } as unknown as TProviderContext["evm"]
}

const blockTimes = (start: number, n: number, gaps: number[]) => {
  const times = [start]
  for (let i = 1; i < n; i++) times.push(times[i - 1]! + gaps[i % gaps.length]!)
  return times
}

const DEBT = "0xd0"

const position = (seed: bigint) =>
  ({
    address: `0x${(0xabc000n + seed).toString(16).padStart(40, "0")}`,
    collateral: "0xc0",
    debt: DEBT,
    addressesProvider: "0xad",
  }) as const

const costBasis = async (
  evm: TProviderContext["evm"],
  principal: bigint,
  seed: bigint,
  unit: CostUnit = "usd",
) => {
  const query = positionCostBasisQuery(evm, position(seed), principal, unit)
  if (typeof query.queryFn !== "function")
    throw new Error("Expected query function")
  return query.queryFn({} as never)
}

const history = async (evm: TProviderContext["evm"], seed = 0n) => {
  const query = positionPnlHistoryQuery(evm, position(seed))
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
      },
    ])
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

  it("is found for a clone created at head", async () => {
    const result = await history(fakeChain({ times, created: D + 999n }), 21n)
    expect(result.creationBlock).toBe(D + 999n)
    expect(result.points.map((p) => p.block)).toEqual([D + 999n])
  })
})

describe("Hourly points", () => {
  // created 2026-12-16T22:00Z, head 2026-12-19, block gaps of 1-13 s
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

  it("reads nav, principal and both prices at each point's own block", async () => {
    const values = (b: bigint) => ({
      price: b * 2n,
      debtPrice: b * 4n,
      nav: b * 3n,
      principal: b + 5n,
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
    expect(readContract).toBe(5)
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

describe("Cost basis", () => {
  // 40 days of 2.5 s blocks
  const times = blockTimes(DEC16, 1_382_400, [2, 3])
  const created = D + 1000n
  const values = (b: bigint) => ({
    price: b - D,
    // 1e8 at the oracle's 8 decimals, so a debt cost reads as the USD cost / 2
    debtPrice: 2n * 10n ** 8n,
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

  it("prices each deposit at its own block, at any age", async () => {
    const opened = 100n * 1000n
    const first = opened + 50n * 5000n
    const second = first + 50n * 5100n
    expect(await costBasis(evm(), 80n, 60n)).toMatchObject([
      { block: created, cost: opened },
      { block: D + 5000n, cost: first },
      { block: D + 5100n, cost: second },
      { block: D + 1_200_000n, cost: (second * 80n) / 200n },
    ])
  })

  it("prices each deposit in the debt asset for a yield-bearing loop", async () => {
    const steps = await costBasis(evm(), 80n, 62n, "debt")
    expect(steps.map(({ cost }) => cost)).toEqual([
      50_000n,
      175_000n,
      302_500n,
      121_000n,
    ])
  })

  it("fails rather than keep the cost of another principal", async () => {
    await expect(costBasis(evm(), 999n, 61n)).rejects.toThrow("has changed")
  })
})

it("fails, rather than charting zeros, when the RPC does not serve past state", async () => {
  const times = blockTimes(DEC16 + 22 * 3600, 60_000, [3])
  await expect(
    history(fakeChain({ times, created: D, archive: false }), 40n),
  ).rejects.toThrow("missing trie node")
})
