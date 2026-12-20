import {
  DOT_ASSET_ID,
  HOLLAR_ASSET_ID,
  VDOT_ASSET_ID,
} from "@galacticcouncil/utils"
import { parseUnits } from "viem"
import { describe, expect, it } from "vitest"

import { type PositionRewardsStatus } from "@/api/rewardsDistributor.utils"
import { type AssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { Ladder, Stall } from "@/modules/strategies/looper/config/abi"
import { buildLoop, USDC_WH } from "@/modules/strategies/looper/config/pairs"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import {
  getLooperPositionSections,
  type LooperPairMarket,
} from "@/modules/strategies/looper/utils/positions"

const NOW = 1_000_000
const DECIMALS = 10
const ORACLE_DECIMALS = 8
const NO_DEBT_HF = 2n ** 256n - 1n

const wad = (value: string) => parseUnits(value, 18)
const units = (value: string) => parseUnits(value, DECIMALS)

const loop = (collateralAssetId: string, debtAssetId: string) =>
  buildLoop({
    collateralAssetId,
    debtAssetId,
    collateral: "0x1",
    aCollateral: "0x2",
    debt: "0x3",
    variableDebt: "0x4",
    aCollateralAssetId: 1,
    eMode: 0,
  })

const YIELD = loop(VDOT_ASSET_ID, DOT_ASSET_ID)
const LONG = loop(DOT_ASSET_ID, HOLLAR_ASSET_ID)
const SHORT = loop(USDC_WH, DOT_ASSET_ID)
const CUSTOM = loop(VDOT_ASSET_ID, HOLLAR_ASSET_ID)

const PRICES: Record<string, number> = {
  [VDOT_ASSET_ID]: 10,
  [DOT_ASSET_ID]: 5,
  [HOLLAR_ASSET_ID]: 1,
  [USDC_WH]: 1,
}
const E_MODES: Record<string, number> = {
  [VDOT_ASSET_ID]: 2,
  [DOT_ASSET_ID]: 2,
}

const reserve = (assetId: string) => ({
  priceInUsd: String(PRICES[assetId]),
  eModeCategoryId: E_MODES[assetId] ?? 0,
})

const market = (
  pair: LooperPosition["pair"],
  overrides: Partial<LooperPairMarket> = {},
): LooperPairMarket => ({
  pair,
  data: { supplyApy: 0.1, supplyApyWithoutProgram: 0.06, borrowApy: 0.04 },
  collateralReserve: reserve(pair.collateralAssetId),
  debtReserve: reserve(pair.debtAssetId),
  ...overrides,
})

const MARKETS = [YIELD, LONG, SHORT, CUSTOM].map((pair) => market(pair))

const position = (
  id: number,
  pair: LooperPosition["pair"],
  overrides: Partial<LooperPosition> = {},
): LooperPosition => ({
  pair,
  id: BigInt(id),
  address: `0x${id}`,
  ladder: Ladder.None,
  closing: false,
  stalled: Stall.None,
  pendingKind: 0,
  pendingDeadline: 0,
  pendingSubmittedAt: 0,
  slippageBps: 100,
  nav: units("100"),
  pnl: units("10"),
  principal: units("80"),
  leverage: wad("3"),
  targetLeverage: wad("3"),
  healthFactor: wad("1.5"),
  feeBudget: 0n,
  ...overrides,
})

type Input = Parameters<typeof getLooperPositionSections>[0]

const build = (positions: LooperPosition[], overrides: Partial<Input> = {}) =>
  getLooperPositionSections({
    positions,
    markets: MARKETS,
    display: (assetId) =>
      ({ symbol: assetId, decimals: DECIMALS }) as AssetDisplay,
    costBases: new Map(),
    rewards: new Map(),
    now: NOW,
    ...overrides,
  })

const onlyRow = (...args: Parameters<typeof build>) =>
  build(...args).sections[0]!.rows[0]!

const withStatus = (status: PositionRewardsStatus) =>
  new Map([["0x1", { prime: { status } }]]) as Input["rewards"]

describe("sections", () => {
  it("splits yield loops from directional trades, newest first within a pair", () => {
    const { sections } = build([
      position(1, LONG),
      position(2, YIELD),
      position(3, LONG),
      position(4, CUSTOM),
    ])

    expect(
      sections.map(({ kind, rows }) => [kind, rows.map((r) => r.position.id)]),
    ).toEqual([
      ["yield", [2n]],
      ["directional", [3n, 1n, 4n]],
    ])
  })

  it("leaves out a section without positions", () => {
    expect(build([position(1, YIELD)]).sections.map((s) => s.kind)).toEqual([
      "yield",
    ])
    expect(build([]).sections).toEqual([])
  })

  it("has totals that add up to the summary", () => {
    const { sections, summary } = build([
      position(1, YIELD),
      position(2, SHORT),
      position(3, LONG),
    ])

    expect(sections.map((s) => s.netValueUsd)).toEqual([1000, 600])
    expect(summary.netValueUsd).toBe(1600)
    expect(summary.exposureUsd).toBe(3000 + 200 + 1500)
  })
})

describe("size and leverage", () => {
  it("shows a long and an unnamed loop as their collateral", () => {
    expect(onlyRow([position(1, LONG)])).toMatchObject({
      side: "long",
      shownLeverage: 3,
      shownSize: { amount: 300, usd: 1500, symbol: DOT_ASSET_ID },
    })
    expect(onlyRow([position(1, YIELD)])).toMatchObject({
      side: null,
      shownLeverage: 3,
      shownSize: { amount: 300, usd: 3000, symbol: VDOT_ASSET_ID },
    })
  })

  it("shows a short as its debt, at one less leverage", () => {
    expect(onlyRow([position(1, SHORT)])).toMatchObject({
      side: "short",
      shownLeverage: 2,
      shownSize: { amount: 40, usd: 200, symbol: DOT_ASSET_ID },
    })
  })

  it("has no value, size or PnL in USD without a price", () => {
    const row = onlyRow([position(1, YIELD)], {
      markets: [
        market(YIELD, {
          collateralReserve: { ...reserve(VDOT_ASSET_ID), priceInUsd: "0" },
        }),
      ],
    })

    expect(row).toMatchObject({
      nav: 100,
      navUsd: null,
      debtAmount: null,
      shownSize: { amount: 300, usd: null },
      pnl: { usd: null, percent: 12.5 },
    })
  })
})

describe("lowest health factor", () => {
  const lowest = (...factors: bigint[]) =>
    build(
      factors.map((healthFactor, i) => position(i, YIELD, { healthFactor })),
    ).summary.lowestHealthFactor

  it("is the minimum, ignoring positions without debt", () => {
    expect(lowest(wad("1.8"))).toBe(1.8)
    expect(lowest(NO_DEBT_HF, wad("1.8"), wad("1.2"))).toBe(1.2)
  })

  it("is unbounded when no position has debt", () => {
    expect(lowest(NO_DEBT_HF, NO_DEBT_HF)).toBe(Infinity)
  })

  it("is missing without positions", () => {
    expect(lowest()).toBeNull()
  })
})

describe("PnL", () => {
  it("comes from the contract for yield loops and shorts", () => {
    expect(onlyRow([position(1, YIELD)]).pnl).toEqual({
      usd: 100,
      percent: 12.5,
    })
    expect(onlyRow([position(1, SHORT)]).pnl).toEqual({
      usd: 10,
      percent: 12.5,
    })
  })

  it("comes from the cost basis for longs, named or not", () => {
    const costUsd = parseUnits("400", DECIMALS + ORACLE_DECIMALS)
    const costBases: Input["costBases"] = new Map([
      ["0x1", { data: [{ block: 1n, costUsd }], isPending: false }],
    ])

    expect(onlyRow([position(1, LONG)], { costBases }).pnl).toEqual({
      usd: 100,
      percent: 25,
    })
    expect(onlyRow([position(1, CUSTOM)], { costBases }).pnl).toEqual({
      usd: 600,
      percent: 150,
    })
  })

  it("is missing while the cost basis is loading", () => {
    expect(
      onlyRow([position(1, LONG)], {
        costBases: new Map([["0x1", { data: undefined, isPending: true }]]),
      }),
    ).toMatchObject({ pnl: null, isPnlLoading: true })
  })

  it("is missing, not loading, when the cost basis failed", () => {
    expect(
      onlyRow([position(1, LONG)], {
        costBases: new Map([["0x1", { data: undefined, isPending: false }]]),
      }),
    ).toMatchObject({ pnl: null, isPnlLoading: false })
  })
})

describe("Net APY", () => {
  it("counts the programme incentive unless the position doesn't earn it", () => {
    const apy = (rewards: Input["rewards"]) =>
      onlyRow([position(1, YIELD)], { rewards }).netApy

    expect(apy(new Map())).toBeCloseTo(3 * 0.1 - 2 * 0.04)
    expect(apy(withStatus({ kind: "earning" }))).toBeCloseTo(3 * 0.1 - 2 * 0.04)
    expect(
      apy(withStatus({ kind: "notEarning", reason: "hollar_debt" })),
    ).toBeCloseTo(3 * 0.06 - 2 * 0.04)
  })

  it("is missing when a rate is unknown", () => {
    const apy = (data: LooperPairMarket["data"]) =>
      onlyRow([position(1, YIELD)], { markets: [market(YIELD, { data })] })
        .netApy

    expect(apy(null)).toBeNull()
    expect(
      apy({ supplyApy: 0.1, supplyApyWithoutProgram: 0.1, borrowApy: null }),
    ).toBeNull()
    expect(
      apy({ supplyApy: null, supplyApyWithoutProgram: null, borrowApy: 0.1 }),
    ).toBeNull()
  })
})

describe("actions", () => {
  const actions = (overrides: Partial<LooperPosition>) => {
    const { status, canDeposit, canExit } = onlyRow([
      position(1, YIELD, overrides),
    ])
    return { status, canDeposit, canExit }
  }
  const inFlight = { pendingKind: 1, pendingDeadline: NOW + 1 }

  it("offers everything on an active position", () => {
    expect(actions({})).toEqual({
      status: "active",
      canDeposit: true,
      canExit: true,
    })
  })

  it("offers nothing while a position is building, withdrawing or closing", () => {
    const none = { canDeposit: false, canExit: false }

    for (const step of [{}, inFlight]) {
      expect(actions({ ...step, ladder: Ladder.Ramp })).toEqual({
        status: "building",
        ...none,
      })
      expect(actions({ ...step, ladder: Ladder.Unwind })).toEqual({
        status: "withdrawing",
        ...none,
      })
      expect(
        actions({ ...step, ladder: Ladder.Unwind, closing: true }),
      ).toEqual({ status: "closing", ...none })
    }
  })

  it("offers nothing on a paused position with a step in flight", () => {
    expect(
      actions({
        ladder: Ladder.Ramp,
        pendingKind: 1,
        pendingDeadline: NOW - 1,
      }),
    ).toEqual({ status: "paused", canDeposit: false, canExit: false })
  })

  it("offers only the way out of a halted build or unwind", () => {
    for (const ladder of [Ladder.Ramp, Ladder.Unwind]) {
      expect(actions({ ladder, stalled: Stall.Returned })).toEqual({
        status: "paused",
        canDeposit: false,
        canExit: true,
      })
    }
  })
})
