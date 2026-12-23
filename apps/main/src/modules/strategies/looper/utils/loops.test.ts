import { describe, expect, it } from "vitest"

import {
  getDefaultDebt,
  getFillsUpTo,
  getGroupBest,
  getGroupRisk,
  getLoopKind,
  getLoopsToRestore,
  getSwapLossBps,
  resolveLoopSelection,
  sortDebtLoops,
  summarizeCollaterals,
} from "@/modules/strategies/looper/utils/loops"

const loop = (
  collateralAssetId: string,
  maxNetApy: number | null,
  unavailable = false,
) => ({ collateralAssetId, maxNetApy, unavailable })

describe("sortDebtLoops", () => {
  it("sorts available loops by APY, unavailable last", () => {
    const sorted = sortDebtLoops([
      loop("5", 0.02),
      loop("5", -0.1),
      loop("5", 0.3, true),
      loop("5", 0.1),
      loop("5", null),
    ])
    expect(sorted.map((l) => [l.maxNetApy, l.unavailable])).toEqual([
      [0.1, false],
      [0.02, false],
      [-0.1, false],
      [null, false],
      [0.3, true],
    ])
  })
})

describe("summarizeCollaterals", () => {
  it("gives an unloopable collateral its most common block reason", () => {
    const [row] = summarizeCollaterals([
      { ...loop("A", 0.1, true), reason: "no liquidity" },
      { ...loop("A", 0.2, true), reason: "can't borrow" },
      { ...loop("A", 0.3, true), reason: "no liquidity" },
    ])
    expect(row!.reason).toBe("no liquidity")
  })

  it("ranks collaterals by their best valid APY, unloopable ones last", () => {
    const rows = summarizeCollaterals([
      loop("A", 0.05),
      loop("A", 0.2),
      loop("B", 0.9, true),
      loop("C", 0.1),
    ])
    expect(rows.map((r) => [r.collateralAssetId, r.valid.length])).toEqual([
      ["A", 2],
      ["C", 1],
      ["B", 0],
    ])
    expect(rows[0]!.best!.maxNetApy).toBe(0.2)
  })
})

describe("getSwapLossBps", () => {
  it("is positive for a loss and negative when the swap beats the oracle", () => {
    expect(getSwapLossBps(100, 99)).toBeCloseTo(100, 6)
    expect(getSwapLossBps(5.05, 5.26)).toBeLessThan(0)
  })
})

describe("getFillsUpTo", () => {
  // USDT/HYPE on mainnet: 68 bps at $100, 195 at $1k
  const hype = [
    { usd: 1000, rampLossBps: 195, unwindLossBps: 151 },
    { usd: 100, rampLossBps: 68, unwindLossBps: 24 },
  ]

  it("returns the largest size where every smaller size fills both ways", () => {
    expect(getFillsUpTo(hype, 75)).toEqual({
      fillsUpTo: 100,
      unwindFills: true,
    })
    expect(
      getFillsUpTo(
        [
          { usd: 100, rampLossBps: 10, unwindLossBps: 10 },
          { usd: 1000, rampLossBps: 90, unwindLossBps: 10 },
          { usd: 10000, rampLossBps: 10, unwindLossBps: 10 },
        ],
        75,
      ).fillsUpTo,
    ).toBe(100)
  })

  it("flags a loop whose unwind fails even at the smallest size", () => {
    // apyUSD debt trades about 3.2% under its oracle
    expect(
      getFillsUpTo([{ usd: 100, rampLossBps: -300, unwindLossBps: 330 }], 75),
    ).toEqual({ fillsUpTo: 0, unwindFills: false })
  })
})

describe("getLoopsToRestore", () => {
  const isCustom = (p: { slug: string }) => p.slug.startsWith("custom-")
  const preset = {
    slug: "vdot-dot",
    collateralAssetId: "15",
    debtAssetId: "5",
  }
  const custom = {
    slug: "custom-22-1001355",
    collateralAssetId: "22",
    debtAssetId: "1001355",
  }

  it("restores a custom loop held in a position but missing from the list", () => {
    expect(getLoopsToRestore([custom, custom], [preset], isCustom)).toEqual([
      { collateralAssetId: "22", debtAssetId: "1001355" },
    ])
  })

  it("ignores presets and loops already listed", () => {
    expect(
      getLoopsToRestore([preset, custom], [preset, custom], isCustom),
    ).toEqual([])
  })
})

describe("loop selection", () => {
  const presets: [
    { collateralAssetId: string; debtAssetId: string },
    ...{ collateralAssetId: string; debtAssetId: string }[],
  ] = [
    { collateralAssetId: "1", debtAssetId: "2" },
    { collateralAssetId: "15", debtAssetId: "5" },
  ]
  const summary = (collateralAssetId: string, debts: string[]) => ({
    collateralAssetId,
    valid: debts.map((debtAssetId) => ({ pair: { debtAssetId } })),
  })
  const summaries = [
    summary("15", ["10", "5"]),
    summary("22", ["7", "8"]),
    summary("30", ["9"]),
    summary("40", []),
  ]
  const canBuild = () => true
  const resolve = (
    collateral?: string,
    debt?: string,
    opts: Partial<Parameters<typeof resolveLoopSelection>[0]> = {},
  ) =>
    resolveLoopSelection({
      collateral,
      debt,
      presets,
      summaries,
      canBuild,
      ...opts,
    })
  const pair = (collateralAssetId: string, debtAssetId: string) => ({
    collateralAssetId,
    debtAssetId,
  })

  describe("getDefaultDebt", () => {
    it("takes the highest-APY valid debt when the preset's is not valid", () => {
      expect(getDefaultDebt("15", presets, [summary("15", ["10", "11"])])).toBe(
        "10",
      )
    })

    it("is null without a valid debt", () => {
      expect(getDefaultDebt("40", presets, summaries)).toBeNull()
      expect(getDefaultDebt("99", presets, summaries)).toBeNull()
    })
  })

  describe("resolveLoopSelection", () => {
    it("falls back to the first preset for a missing or invalid collateral", () => {
      expect(resolve()).toEqual(pair("1", "2"))
      expect(resolve(undefined, "7")).toEqual(pair("1", "2"))
      expect(resolve("99", "7")).toEqual(pair("1", "2"))
      expect(resolve("40", "7")).toEqual(pair("1", "2"))
    })

    it("keeps a valid collateral and debt", () => {
      expect(resolve("15", "10")).toEqual(pair("15", "10"))
      expect(resolve("22", "8")).toEqual(pair("22", "8"))
    })

    it("uses the preset's debt for a missing or invalid debt", () => {
      expect(resolve("15")).toEqual(pair("15", "5"))
      expect(resolve("15", "7")).toEqual(pair("15", "5"))
    })

    it("uses the highest-APY debt when no preset applies", () => {
      expect(resolve("22")).toEqual(pair("22", "7"))
      expect(resolve("30", "1")).toEqual(pair("30", "9"))
    })

    it("keeps a buildable URL pair while loading", () => {
      expect(resolve("99", "7", { summaries: null })).toEqual(pair("99", "7"))
    })

    it("falls back to the first preset while loading otherwise", () => {
      const loading = { summaries: null, canBuild: () => false }
      expect(resolve("99", "7", loading)).toEqual(pair("1", "2"))
      expect(resolve("15", undefined, { summaries: null })).toEqual(
        pair("1", "2"),
      )
      expect(resolve(undefined, "7", { summaries: null })).toEqual(
        pair("1", "2"),
      )
    })
  })
})

describe("getGroupBest", () => {
  const l = (
    pair: string,
    maxNetApy: number | null,
    maxNetApyLeverage: number,
    maxLeverage: number,
    unavailable = false,
  ) => ({
    pair,
    maxNetApy,
    maxNetApyLeverage,
    maxLeverage,
    supplyApy: maxNetApy,
    borrowApy: 0.01,
    unavailable,
  })

  it("takes the best APY with its loop's pair, leverage and rates, and the highest max leverage, skipping unavailable", () => {
    expect(
      getGroupBest([
        l("A/B", 0.2, 1.1, 3),
        l("A/C", 0.1, 5, 5),
        l("A/D", 0.9, 9, 9, true),
        l("A/E", null, 4, 4),
      ]),
    ).toEqual({
      pair: "A/B",
      maxNetApy: 0.2,
      maxNetApyLeverage: 1.1,
      supplyApy: 0.2,
      borrowApy: 0.01,
      maxLeverage: 5,
    })
    expect(getGroupBest([l("A/B", 1, 2, 2, true)])).toBeNull()
  })

  it("clears the APY and rates when no open loop has an APY, keeping the highest max leverage", () => {
    expect(getGroupBest([l("A/B", null, 2, 2), l("A/C", null, 3, 3)])).toEqual({
      pair: null,
      maxNetApy: null,
      maxNetApyLeverage: 3,
      supplyApy: null,
      borrowApy: null,
      maxLeverage: 3,
    })
  })
})

describe("getGroupRisk", () => {
  const l = (
    pair: string,
    level: "low" | "medium" | "high",
    largestFall: number | null,
    hf: number,
    unavailable = false,
  ) => ({ pair, risk: { level, largestFall }, hf, unavailable })

  it("takes the worst level, largest fall and lowest hf of open loops", () => {
    expect(
      getGroupRisk([
        l("a", "medium", 0.1, 1.2),
        l("b", "high", 0.05, 1.1),
        l("c", "medium", 0.2, 1.3),
        l("d", "high", 0.9, 1.01, true),
      ]),
    ).toEqual({ level: "high", largestFall: 0.2, worstPair: "c", hf: 1.1 })
  })

  it("is null while a risk loads, undefined with no open loop", () => {
    expect(
      getGroupRisk([{ pair: "a", risk: null, hf: 1.1, unavailable: false }]),
    ).toBeNull()
    expect(getGroupRisk([l("a", "low", 0, 1.1, true)])).toBeUndefined()
  })
})

describe("getLoopKind", () => {
  const usd = ["222", "43"]
  const side = (assetId: string, eMode: number) => ({ assetId, eMode })

  it("is yield within one eMode category", () => {
    expect(getLoopKind(side("15", 2), side("5", 2), usd)).toBe("yield")
  })

  it("counts USD-pegged assets outside eMode as stablecoins", () => {
    expect(getLoopKind(side("43", 0), side("222", 0), usd)).toBe("yield")
    expect(getLoopKind(side("43", 0), side("10", 1), usd)).toBe("yield")
  })

  it("is directional across categories or outside eMode", () => {
    expect(getLoopKind(side("44", 5), side("10", 1), usd)).toBe("directional")
    expect(getLoopKind(side("1000752", 4), side("10", 1), usd)).toBe(
      "directional",
    )
    expect(getLoopKind(side("1001355", 0), side("1001357", 0), usd)).toBe(
      "directional",
    )
  })
})
