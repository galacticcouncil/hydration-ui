import {
  DOT_ASSET_ID,
  HOLLAR_ASSET_ID,
  HUSDC_WH_ASSET_ID,
  HUSDT_WH_ASSET_ID,
  PRIME_ASSET_ID,
  VDOT_ASSET_ID,
} from "@galacticcouncil/utils"
import { mapValues, omit } from "remeda"
import { parseUnits } from "viem"
import { describe, expect, it } from "vitest"

import { type PositionRewardsStatus } from "@/api/rewardsDistributor.utils"
import { type AssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { Ladder, Stall } from "@/modules/strategies/looper/config/abi"
import {
  buildLoop,
  EURC,
  USDC_WH,
  USDT_WH,
} from "@/modules/strategies/looper/config/pairs"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import {
  getLooperPositionSections,
  getShownSize,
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
const EURC_SHORT = loop(EURC, DOT_ASSET_ID)
const CUSTOM = loop(VDOT_ASSET_ID, HOLLAR_ASSET_ID)
const STABLE = loop(HUSDT_WH_ASSET_ID, USDT_WH)
const PRIME = loop(PRIME_ASSET_ID, HOLLAR_ASSET_ID)

const PRICES: Record<string, number> = {
  [VDOT_ASSET_ID]: 10,
  [DOT_ASSET_ID]: 5,
  [HOLLAR_ASSET_ID]: 1,
  [USDC_WH]: 1,
  [HUSDT_WH_ASSET_ID]: 1,
  [USDT_WH]: 1,
  [PRIME_ASSET_ID]: 1.25,
}
const E_MODES: Record<string, number> = {
  [VDOT_ASSET_ID]: 2,
  [DOT_ASSET_ID]: 2,
  [HUSDT_WH_ASSET_ID]: 1,
  [USDT_WH]: 1,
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

const MARKETS = [YIELD, LONG, SHORT, CUSTOM, STABLE, PRIME].map((pair) =>
  market(pair),
)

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
  minIntentAToken: 0n,
  minIntentDebt: 0n,
  nav: units("100"),
  principal: units("80"),
  debt: units("400"),
  leverage: wad("3"),
  targetLeverage: wad("3"),
  healthFactor: wad("1.5"),
  feeBudget: 0n,
  debtAssetBalance: 0n,
  ...overrides,
})

type Input = Parameters<typeof getLooperPositionSections>[0]

const build = (positions: LooperPosition[], overrides: Partial<Input> = {}) =>
  getLooperPositionSections({
    positions,
    markets: MARKETS,
    display: (assetId) =>
      ({ symbol: assetId, decimals: DECIMALS }) as AssetDisplay,
    principalHistories: new Map(),
    closeValues: new Map(),
    closedPositions: [],
    closes: new Map(),
    rewards: new Map(),
    program: null,
    unread: null,
    now: NOW,
    ...overrides,
  })

const usd = (value: number) => parseUnits(String(value), ORACLE_DECIMALS)

type Change = {
  // collateral
  principal: number
  nav?: number
  // USD, at the change's block
  price: number
  debtPrice?: number
}

const principalHistory = (...changes: Change[]): Input["principalHistories"] =>
  new Map([
    [
      "0x1",
      {
        data: changes.map(
          ({ principal, nav = principal, price, debtPrice = 1 }, i) => ({
            time: i,
            block: BigInt(i),
            nav: units(String(nav)),
            principal: units(String(principal)),
            price: usd(price),
            debtPrice: usd(debtPrice),
            nonce: 0n,
          }),
        ),
        isPending: false,
      },
    ],
  ])

const marketAt = (
  pair: LooperPosition["pair"],
  collateralPrice: number,
  debtPrice: number,
) => {
  const priced = (assetId: string, price: number) => ({
    ...reserve(assetId),
    priceInUsd: String(price),
  })
  return market(pair, {
    collateralReserve: priced(pair.collateralAssetId, collateralPrice),
    debtReserve: priced(pair.debtAssetId, debtPrice),
  })
}

const closeValues = (value: number): Input["closeValues"] =>
  new Map([["0x1", value]])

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
    const row = onlyRow([position(1, STABLE)], {
      markets: [
        market(STABLE, {
          collateralReserve: {
            ...reserve(HUSDT_WH_ASSET_ID),
            priceInUsd: "0",
          },
        }),
      ],
      principalHistories: principalHistory({ principal: 80, price: 1 }),
    })

    expect(row).toMatchObject({
      nav: 100,
      navUsd: null,
      debtAmount: 400,
      shownSize: { amount: 300, usd: null },
      pnl: null,
      isPnlLoading: false,
    })
  })
})

describe("debt", () => {
  it("is what a building position already owes, ahead of its size", () => {
    const row = onlyRow([
      position(1, YIELD, {
        ladder: Ladder.Ramp,
        leverage: wad("1"),
        debt: units("40"),
      }),
    ])

    expect(row).toMatchObject({ status: "building", debtAmount: 40, size: 100 })
  })

  it("is zero once repaid, whatever leverage still says", () => {
    const row = onlyRow([position(1, YIELD, { closing: true, debt: 0n })])

    expect(row).toMatchObject({ debtAmount: 0, size: 300 })
  })
})

describe("shown size of a resized position", () => {
  const resized = (pair: LooperPosition["pair"]) =>
    getShownSize(pair, {
      nav: 150,
      leverage: 3,
      collateral: { symbol: pair.collateralAssetId },
      debt: { symbol: pair.debtAssetId },
      collateralPriceUsd: PRICES[pair.collateralAssetId]!,
      debtPriceUsd: PRICES[pair.debtAssetId]!,
    })

  it("is a short's debt in the shorted asset, perps-style", () => {
    expect(resized(SHORT)).toEqual({
      amount: 60,
      usd: 300,
      symbol: DOT_ASSET_ID,
    })
  })

  it("is a long's collateral", () => {
    expect(resized(LONG)).toEqual({
      amount: 450,
      usd: 2250,
      symbol: DOT_ASSET_ID,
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

describe("health factor of an unwinding position", () => {
  // position #10 on mainnet at block 18707377
  const received = {
    ladder: Ladder.Unwind,
    pendingKind: 2,
    pendingDeadline: NOW + 1,
    healthFactor: wad("1.0607"),
    debt: units("2.2128"),
    debtAssetBalance: units("0.2363"),
  }
  const rowOf = (overrides: Partial<LooperPosition>) =>
    onlyRow([position(1, SHORT, { ...received, ...overrides })])

  it("counts what a step received as repaid, as the next block does", () => {
    for (const closing of [false, true]) {
      const row = rowOf({ closing })
      expect(row.healthFactor).toBeCloseTo(1.1875, 3)
      expect(row.liquidationAlert).toBeNull()
    }
  })

  it("still warns when the position is close to liquidation regardless", () => {
    const row = rowOf({ healthFactor: wad("0.95") })
    expect(row.healthFactor).toBeCloseTo(1.0636, 3)
    expect(row.liquidationAlert).toBe("warning")
  })

  it("is Aave's own once paused: nothing repays until it is resumed", () => {
    for (const paused of [
      { stalled: Stall.Returned },
      { pendingDeadline: NOW - 1 },
    ]) {
      const row = rowOf(paused)
      expect(row.healthFactor).toBe(1.0607)
      expect(row.liquidationAlert).toBe("warning")
    }
  })

  it("is unbounded once what it received covers the debt", () => {
    const row = rowOf({ closing: true, debtAssetBalance: units("2.3") })
    expect(row.healthFactor).toBe(Infinity)
    expect(row.liquidationPrice).toBeNull()
  })
})

describe("PnL", () => {
  it("counts the deposit's own price move on a short", () => {
    const { pnl } = onlyRow([position(1, EURC_SHORT)], {
      markets: [marketAt(EURC_SHORT, 1.0697, 5)],
      principalHistories: principalHistory({ principal: 1000, price: 1.0939 }),
      closeValues: closeValues(1000),
    })
    expect(pnl?.usd).toBeCloseTo(-24.2, 6)
    expect(pnl?.isApprox).toBe(false)
  })

  it("is what closing pays minus what the deposit cost, on every loop", () => {
    const deposited = (price: number) => ({
      principalHistories: principalHistory({ principal: 80, price }),
    })
    // 98 DOT at $5 on 80 deposited at $4
    expect(
      onlyRow([position(1, LONG)], {
        ...deposited(4),
        closeValues: closeValues(98),
      }).pnl,
    ).toEqual({ usd: 170, percent: 53.125, isApprox: false })
    // 78 USDC at $1 on 80 deposited at $1
    expect(
      onlyRow([position(1, SHORT)], {
        ...deposited(1),
        closeValues: closeValues(78),
      }).pnl,
    ).toEqual({ usd: -2, percent: -2.5, isApprox: false })
    // 80 PRIME at $1.25 on 80 deposited at $1
    expect(
      onlyRow([position(1, PRIME)], {
        ...deposited(1),
        closeValues: closeValues(80),
      }).pnl,
    ).toEqual({ usd: 20, percent: 25, isApprox: false })
  })

  it("counts the share price growth of a stable loop's deposit", () => {
    const { pnl } = onlyRow([position(1, STABLE)], {
      markets: [marketAt(STABLE, 1.05, 1)],
      principalHistories: principalHistory({ principal: 100, price: 1 }),
      closeValues: closeValues(100),
    })
    expect(pnl?.usd).toBeCloseTo(5, 6)
    expect(pnl?.percent).toBeCloseTo(5, 6)
  })

  it("keeps each deposit at its own price after a top-up", () => {
    // $400 and $500 went in, 200 DOT at $5 come back
    expect(
      onlyRow([position(1, LONG)], {
        principalHistories: principalHistory(
          { principal: 100, price: 4 },
          { principal: 200, price: 5 },
        ),
        closeValues: closeValues(200),
      }).pnl,
    ).toMatchObject({ usd: 100 })
  })

  it("counts the net value, marked approximate, without a close value", () => {
    for (const [pair, usd] of [
      [LONG, 100],
      [SHORT, 20],
      [STABLE, 20],
      [YIELD, 200],
    ] as const) {
      const { pnl } = onlyRow([position(1, pair)], {
        principalHistories: principalHistory({
          principal: 80,
          price: PRICES[pair.collateralAssetId]!,
          debtPrice: PRICES[pair.debtAssetId]!,
        }),
      })
      expect(pnl).toEqual({ usd, percent: 25, isApprox: true })
    }
  })

  it("is missing on every loop while its principal history loads, or if it failed", () => {
    for (const pair of [LONG, SHORT, CUSTOM, STABLE, YIELD, PRIME])
      for (const isPending of [true, false])
        expect(
          onlyRow([position(1, pair)], {
            principalHistories: new Map([["0x1", { isPending }]]),
            closeValues: closeValues(98),
          }),
        ).toMatchObject({ pnl: null, isPnlLoading: isPending })
  })
})

describe("PnL vs holding the debt asset", () => {
  const vdotLoop = (overrides: Partial<Input> = {}) =>
    onlyRow([position(1, YIELD)], {
      markets: [marketAt(YIELD, 8.08, 4)],
      principalHistories: principalHistory({
        principal: 100,
        price: 10,
        debtPrice: 5,
      }),
      closeValues: closeValues(100),
      ...overrides,
    })

  it("is what a vDOT loop earned in DOT, next to its real dollar loss", () => {
    const { pnl, vsHolding } = vdotLoop()
    expect(pnl?.usd).toBeCloseTo(-192, 6)
    expect(pnl?.percent).toBeCloseTo(-19.2, 6)
    expect(vsHolding).toMatchObject({ symbol: DOT_ASSET_ID, isApprox: false })
    expect(vsHolding?.amount).toBeCloseTo(2, 6)
    expect(vsHolding?.usd).toBeCloseTo(8, 6)
  })

  it("is approximate without a close value, as PnL is", () => {
    expect(vdotLoop({ closeValues: new Map() }).vsHolding?.isApprox).toBe(true)
  })

  it("is missing until the principal history is read, or without a price", () => {
    expect(
      vdotLoop({ principalHistories: new Map([["0x1", { isPending: true }]]) })
        .vsHolding,
    ).toBeNull()
    expect(
      vdotLoop({ markets: [marketAt(YIELD, 8.08, 0)] }).vsHolding,
    ).toBeNull()
  })

  it("is announced while the principal history loads, only where it will show", () => {
    const loading: Partial<Input> = {
      principalHistories: new Map([["0x1", { isPending: true }]]),
    }
    expect(vdotLoop(loading).isVsHoldingLoading).toBe(true)
    expect(vdotLoop().isVsHoldingLoading).toBe(false)
    for (const pair of [STABLE, PRIME, LONG, SHORT, CUSTOM])
      expect(onlyRow([position(1, pair)], loading).isVsHoldingLoading).toBe(
        false,
      )
  })

  it("is missing when a deposit's debt price is, while the PnL stays", () => {
    const { pnl, vsHolding } = vdotLoop({
      principalHistories: principalHistory({
        principal: 100,
        price: 10,
        debtPrice: 0,
      }),
    })
    expect(pnl?.usd).toBeCloseTo(-192, 6)
    expect(vsHolding).toBeNull()
  })

  it("is left out where the debt is a stablecoin and on directional trades", () => {
    for (const pair of [STABLE, PRIME, LONG, SHORT, CUSTOM])
      expect(
        onlyRow([position(1, pair)], {
          principalHistories: principalHistory({ principal: 80, price: 1 }),
        }).vsHolding,
      ).toBeNull()
  })
})

describe("Realized PnL", () => {
  it("is what a partial withdraw paid above the cost it removed", () => {
    // 100 grows to 120 and half of it comes out
    expect(
      onlyRow([position(1, STABLE, { nav: units("60") })], {
        principalHistories: principalHistory(
          { principal: 100, price: 1 },
          { principal: 50, nav: 60, price: 1 },
        ),
        closeValues: closeValues(60),
      }),
    ).toMatchObject({
      pnl: { usd: 10 },
      realized: { pnl: 10, withdrawn: 60, cost: 50 },
    })
  })

  it("matches a real vDOT loop that paid out 5 vDOT", () => {
    // mainnet position #3: opened at block 18,200,079, paid out at 18,435,774
    const { navUsd, pnl, realized } = onlyRow(
      [position(1, YIELD, { nav: units("45.4602119976") })],
      {
        markets: [marketAt(YIELD, 0.88070418, 0.52559629)],
        principalHistories: principalHistory(
          {
            principal: 50.4998724036,
            nav: 50.4998723986,
            price: 0.91390093,
            debtPrice: 0.5456857,
          },
          {
            principal: 45.4959425344,
            nav: 45.4602119976,
            price: 0.88070418,
            debtPrice: 0.52559629,
          },
        ),
      },
    )
    expect(realized?.withdrawn).toBeCloseTo(4.4035, 4)
    expect(realized?.cost).toBeCloseTo(4.5731, 4)
    expect(realized?.pnl).toBeCloseTo(-0.1696, 4)
    expect(navUsd! - pnl!.usd).toBeCloseTo(41.5788, 4)
  })

  it("counts each payout in USD at its own block, on every loop", () => {
    expect(
      onlyRow([position(1, YIELD)], {
        principalHistories: principalHistory(
          { principal: 100, price: 10, debtPrice: 5 },
          { principal: 50, price: 9, debtPrice: 4 },
        ),
      }).realized,
    ).toEqual({ pnl: -50, withdrawn: 450, cost: 500 })
  })

  it("is missing until the principal history is read", () => {
    expect(
      onlyRow([position(1, LONG)], {
        principalHistories: new Map([["0x1", { isPending: true }]]),
      }).realized,
    ).toBeNull()
  })
})

const withdrawnInPart = (): Partial<Input> => ({
  principalHistories: principalHistory(
    { principal: 100, price: 1 },
    { principal: 50, nav: 60, price: 1 },
  ),
  closeValues: closeValues(60),
})
const WITHDRAWN_IN_PART = position(1, STABLE, {
  nav: units("60"),
  principal: units("50"),
})

type Program = NonNullable<Input["program"]>
type Prime = {
  claimed: number
  claimable: number
}

const PRIME_DECIMALS = 6
const prime = (value: number) => parseUnits(String(value), PRIME_DECIMALS)
const read = <T>(data: T) => ({ data, isPending: false })
const LOADING = { isPending: true }
const UNREADABLE = { isPending: false }

const program = (
  earned: Record<string, Prime>,
  overrides: Partial<Program> = {},
): Program => ({
  deployed: read(true),
  root: read("0xf00d"),
  // the root's amounts are cumulative
  tree: read({
    claims: mapValues(earned, ({ claimed, claimable }) => ({
      claimable: String(prime(claimed + claimable)),
      proof: [],
    })),
  }),
  latest: read({}),
  claimed: new Map(
    Object.entries(earned).map(([address, { claimed }]) => [
      address,
      read(prime(claimed)),
    ]),
  ),
  decimals: PRIME_DECIMALS,
  priceUsd: read("1.25"),
  ...overrides,
})

describe("Total PnL of a position", () => {
  it("adds what a withdraw realized to the PnL, over everything deposited", () => {
    const { total, deposited } = onlyRow([WITHDRAWN_IN_PART], withdrawnInPart())
    expect(total).toMatchObject({
      usd: 20,
      percent: 20,
      isApprox: false,
      isLoading: false,
      parts: { pnl: { usd: 10 }, realized: { usd: 10 } },
    })
    expect(deposited).toEqual({ amount: 100, usd: 100 })
  })

  it("counts PRIME claimed and claimable, so claiming doesn't change it", () => {
    const totalOf = (claimed: number, claimable: number) =>
      onlyRow([WITHDRAWN_IN_PART], {
        ...withdrawnInPart(),
        program: program({ "0x1": { claimed, claimable } }),
      })
    const before = totalOf(4, 20)
    // 24 PRIME at $1.25
    expect(before.rewards).toEqual({ amount: 24, usd: 30 })
    expect(before.total).toMatchObject({
      usd: 50,
      percent: 50,
      parts: { rewards: { usd: 30 } },
    })
    expect(totalOf(24, 0).total).toEqual(before.total)
  })

  describe("closed once and deposited into again", () => {
    const reopened = (payout?: { collateral: bigint; debt: bigint }) => {
      const step = (block: bigint, principal: string, price: number) => ({
        time: Number(block),
        block,
        nav: units(principal),
        principal: units(principal),
        price: usd(price),
        debtPrice: usd(1),
        nonce: 0n,
      })
      return onlyRow([position(1, STABLE, { nav: units("40") })], {
        display: (assetId) =>
          ({
            symbol: assetId,
            decimals: assetId === USDT_WH ? 6 : DECIMALS,
          }) as AssetDisplay,
        markets: [marketAt(STABLE, 1.75, 1)],
        principalHistories: new Map([
          [
            "0x1",
            {
              data: [
                step(1n, "100", 1),
                { ...step(2n, "0", 1), payout },
                step(3n, "40", 1.5),
              ],
              isPending: false,
            },
          ],
        ]),
        closeValues: closeValues(40),
      })
    }

    it("counts what the earlier close paid", () => {
      expect(
        reopened({ collateral: units("90"), debt: 5_000_000n }),
      ).toMatchObject({
        // 40 at $1.75 on 40 deposited at $1.5
        pnl: { usd: 10 },
        realized: { pnl: -5, withdrawn: 95, cost: 100 },
        deposited: { amount: 140, usd: 160 },
        total: { usd: 5, percent: 3.125 },
      })
    })

    it("has no total when that payout couldn't be read, but keeps its PnL", () => {
      expect(reopened()).toMatchObject({
        pnl: { usd: 10 },
        realized: null,
        deposited: { amount: 140, usd: 160 },
        total: {
          usd: null,
          isLoading: false,
          parts: { pnl: { usd: 10 }, realized: { usd: null } },
        },
      })
    })
  })

  describe("tells apart rewards", () => {
    const EARNED = { "0x1": { claimed: 4, claimable: 20 } }
    const withProgram = (input: Input["program"]) =>
      onlyRow([WITHDRAWN_IN_PART], { ...withdrawnInPart(), program: input })
    const missing = (isLoading: boolean) => ({ usd: null, isLoading })

    it("of a programme that isn't running, which are zero", () => {
      for (const none of [
        null,
        program(EARNED, {
          deployed: read(false),
          root: LOADING,
          tree: LOADING,
          latest: LOADING,
          claimed: new Map([["0x1", LOADING]]),
        }),
        program(EARNED, {
          root: read(null),
          tree: LOADING,
          latest: read(null),
          claimed: new Map([["0x1", LOADING]]),
        }),
      ])
        expect(withProgram(none)).toMatchObject({
          rewards: { amount: 0, usd: 0 },
          total: { usd: 20, isLoading: false },
        })
    })

    it("still loading, and those that couldn't be read, from zero", () => {
      for (const [state, isLoading] of [
        [LOADING, true],
        [UNREADABLE, false],
      ] as const)
        for (const reads of [
          { deployed: state },
          { root: state },
          { tree: state },
          { root: read(null), tree: LOADING, latest: state },
          { claimed: new Map([["0x1", state]]) },
          { priceUsd: state },
        ])
          expect(withProgram(program(EARNED, reads))).toMatchObject({
            pnl: { usd: 10 },
            realized: { pnl: 10 },
            rewards: null,
            total: {
              ...missing(isLoading),
              parts: {
                pnl: { usd: 10 },
                realized: { usd: 10 },
                rewards: missing(isLoading),
              },
            },
          })
    })

    it("without a price, or under a root whose file isn't served yet, from zero", () => {
      for (const reads of [{ priceUsd: read("0") }, { tree: read(null) }])
        expect(withProgram(program(EARNED, reads)).total).toMatchObject(
          missing(false),
        )
    })

    it("claimed before from those claimable, once no root is live", () => {
      expect(
        withProgram(program(EARNED, { root: read(null), tree: LOADING })),
      ).toMatchObject({ rewards: { amount: 4, usd: 5 } })
    })

    it("that are none, whose price doesn't matter", () => {
      expect(
        withProgram(
          program(
            { "0x1": { claimed: 0, claimable: 0 } },
            {
              priceUsd: UNREADABLE,
            },
          ),
        ).total,
      ).toMatchObject({ usd: 20 })
      expect(
        withProgram(
          program(EARNED, {
            tree: read({ claims: {} }),
            claimed: new Map([["0x1", read(0n)]]),
          }),
        ).total,
      ).toMatchObject({ usd: 20 })
    })

    it("by the position's address, however it is written", () => {
      const { rewards } = onlyRow([position(1, STABLE, { address: "0xAb" })], {
        program: program({ "0xab": { claimed: 0, claimable: 20 } }),
      })
      expect(rewards).toEqual({ amount: 20, usd: 25 })
    })
  })
})

// the oracle answers 0 for a price it doesn't have
describe("A price missing at a change of the principal", () => {
  const missing = { usd: null, isLoading: false }
  const withHistory = (...changes: Change[]) =>
    onlyRow([WITHDRAWN_IN_PART], {
      principalHistories: principalHistory(...changes),
      closeValues: closeValues(60),
    })

  it("leaves what the deposit cost, and so its PnL, unknown", () => {
    expect(withHistory({ principal: 100, price: 0 })).toMatchObject({
      pnl: null,
      isPnlLoading: false,
      realized: { pnl: 0, withdrawn: 0, cost: 0 },
      deposited: { amount: 100, usd: null },
      total: { ...missing, parts: { pnl: missing, realized: { usd: 0 } } },
    })
  })

  it("leaves what a withdrawal realized unknown, but not the PnL of the rest", () => {
    expect(
      withHistory(
        { principal: 100, price: 1 },
        { principal: 50, nav: 60, price: 0 },
      ),
    ).toMatchObject({
      pnl: { usd: 10 },
      realized: null,
      deposited: { amount: 100, usd: 100 },
      total: { ...missing, parts: { pnl: { usd: 10 }, realized: missing } },
    })
  })

  it("leaves what a withdrawal realized unknown when the cost it removed is", () => {
    expect(
      withHistory(
        { principal: 100, price: 0 },
        { principal: 50, nav: 60, price: 1 },
      ),
    ).toMatchObject({ pnl: null, realized: null })
  })
})

const TOKEN_DECIMALS: Record<string, number> = {
  [HUSDC_WH_ASSET_ID]: 18,
  [HUSDT_WH_ASSET_ID]: 18,
  [PRIME_ASSET_ID]: 6,
  [HOLLAR_ASSET_ID]: 18,
  [USDC_WH]: 6,
  [USDT_WH]: 6,
  [DOT_ASSET_ID]: 10,
}

type Closed = {
  id: number
  pair: LooperPosition["pair"]
  changes: (Omit<Change, "principal"> & {
    principal: string
    payout?: { collateral: string; debt: string }
    // unix seconds
    time?: number
  })[]
}

const closedInput = (positions: Closed[]): Partial<Input> => ({
  display: (assetId) =>
    ({
      symbol: assetId,
      decimals: TOKEN_DECIMALS[assetId] ?? DECIMALS,
    }) as AssetDisplay,
  closedPositions: positions.map(({ id, pair }) => ({
    isClosed: true,
    id: BigInt(id),
    address: `0x${id}`,
    nonce: 0n,
    targetLeverage: wad("3"),
    pair,
  })),
  closes: new Map(
    positions.map(({ id, pair, changes }) => {
      const collateral = (value: string) =>
        parseUnits(value, TOKEN_DECIMALS[pair.collateralAssetId]!)
      const debt = (value: string) =>
        parseUnits(value, TOKEN_DECIMALS[pair.debtAssetId]!)
      return [
        `0x${id}` as const,
        {
          data: changes.map(
            (
              { principal, nav, price, debtPrice = 1, payout, time = 0 },
              i,
            ) => ({
              time,
              block: BigInt(i),
              nav: collateral(nav === undefined ? principal : String(nav)),
              principal: collateral(principal),
              price: usd(price),
              debtPrice: usd(debtPrice),
              nonce: 0n,
              payout: payout && {
                collateral: collateral(payout.collateral),
                debt: debt(payout.debt),
              },
            }),
          ),
          isPending: false,
        },
      ]
    }),
  ),
})

// mainnet, amounts and oracle prices at the deposit's and the close's blocks
const REAL_CLOSES: (Closed & { usd: number; percent: number })[] = [
  {
    id: 1,
    pair: loop(HUSDC_WH_ASSET_ID, USDC_WH),
    changes: [
      { principal: "15000", price: 1.0034828 },
      {
        principal: "0",
        price: 1.00371826,
        debtPrice: 0.99986715,
        payout: { collateral: "14433.56300862", debt: "452.683828" },
      },
    ],
    usd: -112.39,
    percent: -0.75,
  },
  {
    id: 2,
    pair: loop(HUSDC_WH_ASSET_ID, USDT_WH),
    changes: [
      { principal: "6248", price: 1.0034828 },
      {
        principal: "0",
        price: 1.00379021,
        debtPrice: 0.99883979,
        payout: { collateral: "6037.63372782", debt: "116.737811" },
      },
    ],
    usd: -92.64,
    percent: -1.48,
  },
  {
    id: 4,
    pair: PRIME,
    changes: [
      { principal: "71.288452", price: 1.07665572 },
      {
        principal: "0",
        price: 1.07665572,
        payout: { collateral: "68.397693", debt: "3.07655265" },
      },
    ],
    usd: -0.04,
    percent: -0.05,
  },
  {
    id: 6,
    pair: STABLE,
    changes: [
      { principal: "9.96673909", price: 1.00304269 },
      {
        principal: "0",
        price: 1.00384148,
        debtPrice: 0.99883979,
        payout: { collateral: "9.57619072", debt: "0.296058" },
      },
    ],
    usd: -0.09,
    percent: -0.88,
  },
]

const closedAt = (id: number, time: number): Closed => ({
  id,
  pair: STABLE,
  changes: [
    { principal: "100", price: 1 },
    {
      principal: "0",
      price: 1,
      payout: { collateral: "99", debt: "1" },
      time,
    },
  ],
})

describe("closed positions", () => {
  const buildClosed = (positions: Closed[], overrides: Partial<Input> = {}) =>
    build([], { ...closedInput(positions), ...overrides }).closed

  it.each(REAL_CLOSES)(
    "gives the result of real close #$id: $usd USD, $percent %",
    (close) => {
      const [row] = buildClosed([close])
      expect(row?.result?.pnl.usd).toBeCloseTo(close.usd, 2)
      expect(row?.result?.pnl.percent).toBeCloseTo(close.percent, 2)
    },
  )

  it("shows what went in and what came out in each asset, adding up to the result", () => {
    const [row] = buildClosed([REAL_CLOSES[0]!])
    const { deposited, paid, pnl } = row!.result!
    expect(deposited.amount).toBe(15_000)
    expect(deposited.usd).toBeCloseTo(15_052.24, 2)
    expect(paid.collateral.amount).toBeCloseTo(14_433.563, 3)
    expect(paid.debt.amount).toBeCloseTo(452.683828, 6)
    expect(paid.usd).toBeCloseTo(14_939.85, 2)
    expect(paid.collateral.usd + paid.debt.usd).toBeCloseTo(paid.usd, 6)
    expect(paid.usd - deposited.usd).toBeCloseTo(pnl.usd, 6)
  })

  it("adds the rewards it earned to its result", () => {
    const [row] = buildClosed([REAL_CLOSES[0]!], {
      program: program({ "0x1": { claimed: 20, claimable: 4 } }),
    })
    // $30 on top of the -$112.39
    expect(row).toMatchObject({
      rewards: { amount: 24, usd: 30 },
      total: {
        usd: -82.39,
        isApprox: false,
        parts: {
          pnl: { usd: 0 },
          realized: { usd: -112.39 },
          rewards: { usd: 30 },
        },
      },
    })
    // of $15,052.24
    expect(row!.total.percent).toBeCloseTo(-0.547, 3)
  })

  it("has no total while its rewards load, or if they couldn't be read", () => {
    for (const isPending of [true, false]) {
      const [row] = buildClosed([REAL_CLOSES[0]!], {
        program: program({}, { claimed: new Map([["0x1", { isPending }]]) }),
      })
      expect(row).toMatchObject({
        rewards: null,
        total: {
          usd: null,
          isLoading: isPending,
          parts: {
            realized: { usd: -112.39 },
            rewards: { usd: null, isLoading: isPending },
          },
        },
      })
    }
  })

  it("counts top-ups and partial withdrawals made before the close", () => {
    const [row] = buildClosed([
      {
        id: 1,
        pair: STABLE,
        changes: [
          { principal: "60", price: 1 },
          { principal: "100", price: 1 },
          { principal: "50", nav: 60, price: 1 },
          {
            principal: "0",
            price: 1.1,
            debtPrice: 1,
            payout: { collateral: "58", debt: "2" },
          },
        ],
      },
    ])
    const { deposited, paid, pnl } = row!.result!
    expect(deposited).toEqual({ amount: 100, usd: 100 })
    expect(paid.collateral.amount).toBeCloseTo(118, 6)
    // $60 then, and 58 at $1.1
    expect(paid.collateral.usd).toBeCloseTo(123.8, 6)
    expect(paid.debt).toEqual({ amount: 2, usd: 2 })
    expect(pnl.usd).toBeCloseTo(25.8, 6)
    expect(pnl.percent).toBeCloseTo(25.8, 6)
  })

  it("adds up every close of a position opened again in between", () => {
    const close = (debtPrice: number) => ({
      principal: "0",
      price: 1,
      debtPrice,
      payout: { collateral: "90", debt: "4" },
    })
    const [row] = buildClosed([
      {
        id: 1,
        pair: STABLE,
        changes: [
          { principal: "100", price: 1 },
          close(1),
          { principal: "100", price: 1 },
          close(2),
        ],
      },
    ])
    const { deposited, paid, pnl } = row!.result!
    expect(deposited).toEqual({ amount: 200, usd: 200 })
    expect(paid.debt).toEqual({ amount: 8, usd: 12 })
    expect(paid.collateral).toEqual({ amount: 180, usd: 180 })
    expect(pnl).toEqual({ usd: -8, percent: -4 })
  })

  it("has no result when a price it needs was missing, though its date stays", () => {
    const closeWith = (deposit: Partial<Change>, close: Partial<Change>) =>
      buildClosed([
        {
          id: 1,
          pair: STABLE,
          changes: [
            { principal: "100", price: 1, ...omit(deposit, ["principal"]) },
            {
              principal: "0",
              price: 1,
              payout: { collateral: "98", debt: "3" },
              time: 100,
              ...omit(close, ["principal"]),
            },
          ],
        },
      ])[0]
    for (const [deposit, close] of [
      [{ price: 0 }, {}],
      [{}, { price: 0 }],
      [{}, { debtPrice: 0 }],
    ] as const)
      expect(closeWith(deposit, close)).toMatchObject({
        result: null,
        isLoading: false,
        closedAt: 100_000,
        total: { usd: null, isLoading: false },
      })
    // a deposit is all collateral
    expect(closeWith({ debtPrice: 0 }, {})?.result?.pnl.usd).toBeCloseTo(1, 6)
  })

  it("lists the newest close first, whichever position was opened first", () => {
    const rows = buildClosed([
      closedAt(1, 300),
      closedAt(2, 100),
      closedAt(3, 200),
    ])
    expect(rows.map((row) => [row.position.id, row.closedAt])).toEqual([
      [1n, 300_000],
      [3n, 200_000],
      [2n, 100_000],
    ])
  })

  it("tells a result still loading from one that couldn't be read, after those known", () => {
    const rows = buildClosed(
      [closedAt(1, 100), closedAt(2, 0), closedAt(3, 0)],
      {
        closes: new Map([
          [
            "0x1",
            {
              data: [
                {
                  time: 100,
                  block: 1n,
                  nav: 0n,
                  principal: 0n,
                  price: usd(1),
                  debtPrice: usd(1),
                  nonce: 0n,
                  payout: { collateral: 0n, debt: 0n },
                },
              ],
              isPending: false,
            },
          ],
          ["0x2", { isPending: true }],
          ["0x3", { isPending: false }],
        ]),
      },
    )
    expect(
      rows.map(({ position, closedAt, result, isLoading }) => ({
        id: position.id,
        closedAt,
        hasResult: result !== null,
        isLoading,
      })),
    ).toEqual([
      { id: 1n, closedAt: 100_000, hasResult: true, isLoading: false },
      { id: 3n, closedAt: null, hasResult: false, isLoading: false },
      { id: 2n, closedAt: null, hasResult: false, isLoading: true },
    ])
  })

  it("names the pair's side, and a result under a cent has no percentage", () => {
    const [short] = buildClosed([
      {
        id: 1,
        pair: SHORT,
        changes: [
          { principal: "1", price: 1 },
          {
            principal: "0",
            price: 0.996,
            payout: { collateral: "1", debt: "0" },
          },
        ],
      },
    ])
    expect(short).toMatchObject({ side: "short", shownLeverage: 2 })
    expect(short!.result!.pnl.percent).toBe(0)
    expect(buildClosed([REAL_CLOSES[0]!])[0]).toMatchObject({
      side: null,
      shownLeverage: 3,
    })
  })

  it("leaves the open positions' sections and summary as they are, except what's realized", () => {
    const open = [position(1, YIELD), position(2, SHORT)]
    const openFigures = (overrides?: Partial<Input>) => {
      const { sections, summary } = build(open, overrides)
      return { sections, summary: omit(summary, ["realizedPnl"]) }
    }
    expect(openFigures(closedInput(REAL_CLOSES.slice(2)))).toEqual(
      openFigures({ display: closedInput([]).display }),
    )
  })
})

describe("exits", () => {
  it("lists an open position's withdrawals among the closes, newest first", () => {
    const { exits, closed } = build([WITHDRAWN_IN_PART, position(5, STABLE)], {
      ...omit(closedInput([closedAt(2, 300), closedAt(3, 0)]), ["display"]),
      ...withdrawnInPart(),
    })

    expect(closed.map(({ position }) => position.id)).toEqual([2n, 3n])
    expect(exits.map(({ position }) => position.id)).toEqual([2n, 1n, 3n])
    expect(exits[1]).toMatchObject({
      closedAt: 1000,
      result: { deposited: { usd: 50 }, paid: { usd: 60, debt: { usd: 0 } } },
      total: { usd: 10, percent: 20 },
    })
  })

  it("leaves out a position only deposited into", () => {
    expect(
      build([position(1, STABLE)], {
        principalHistories: principalHistory(
          { principal: 50, price: 1 },
          { principal: 80, price: 1 },
        ),
      }).exits,
    ).toEqual([])
  })

  it("has no result when a withdrawal's price is missing, though its date stays", () => {
    const { exits } = build([WITHDRAWN_IN_PART], {
      principalHistories: principalHistory(
        { principal: 100, price: 1 },
        { principal: 50, nav: 60, price: 0 },
      ),
    })
    expect(exits).toMatchObject([
      { closedAt: 1000, result: null, total: { usd: null, isLoading: false } },
    ])
  })
})

describe("Unrealized PnL of a wallet", () => {
  const open = (id = 1) =>
    position(id, EURC_SHORT, { nav: units("60"), principal: units("50") })
  const wallet = (overrides: Partial<Input> = {}) =>
    build([open()], {
      ...withdrawnInPart(),
      ...closedInput([{ ...REAL_CLOSES[0]!, id: 2 }]),
      markets: [marketAt(EURC_SHORT, 1, 5)],
      program: program(
        {
          "0x1": { claimed: 6, claimable: 4 },
          "0x2": { claimed: 16, claimable: 0 },
        },
        { priceUsd: read("1") },
      ),
      ...overrides,
    })

  it("leaves out realized results, rewards and closed positions", () => {
    expect(wallet().summary.unrealizedPnl).toEqual({
      usd: 10,
      isApprox: false,
      isLoading: false,
    })
  })

  it("is the sum of the positions' own PnL, to the cent shown", () => {
    // $0.006 and $0.007 of PnL show as $0.01 each, and add up to $0.02
    const { sections, summary } = build([open(1), open(2)], {
      markets: [marketAt(EURC_SHORT, 1, 5)],
      principalHistories: new Map(
        (["0x1", "0x2"] as const).map((address) => [
          address,
          principalHistory({ principal: 60, price: 1 }).get("0x1")!,
        ]),
      ),
      closeValues: new Map([
        ["0x1", 60.006],
        ["0x2", 60.007],
      ]),
    })
    const totals = sections[0]!.rows.map(({ total }) => total.usd)
    expect(totals).toEqual([0.01, 0.01])
    expect(summary.unrealizedPnl.usd).toBe(0.02)
  })

  it("is approximate when one open position has no quote to close", () => {
    const { sections, summary } = wallet({ closeValues: new Map() })
    expect(sections[0]!.rows[0]!.total.isApprox).toBe(true)
    expect(summary.unrealizedPnl).toMatchObject({ usd: 10, isApprox: true })
  })

  it("is missing while a position itself hasn't been read, open or closed", () => {
    for (const isLoading of [true, false]) {
      const { summary } = wallet({ unread: { isLoading } })
      expect(summary.unrealizedPnl).toMatchObject({ usd: null, isLoading })
      expect(summary.unrealizedPnlPercent).toBeNull()
    }
  })

  it("is missing when an open position's history is, not a closed one's", () => {
    for (const isPending of [true, false]) {
      expect(
        wallet({ principalHistories: new Map([["0x1", { isPending }]]) })
          .summary.unrealizedPnl,
      ).toMatchObject({ usd: null, isLoading: isPending })
      expect(
        wallet({ closes: new Map([["0x2", { isPending }]]) }).summary
          .unrealizedPnl,
      ).toMatchObject({ usd: 10, isLoading: false })
    }
  })

  it("is in percent of the deposits still in, as the position's own PnL", () => {
    const { sections, summary } = wallet()
    expect(summary.unrealizedPnlPercent).toBeCloseTo(
      sections[0]!.rows[0]!.pnl!.percent,
    )
  })

  it("keeps apart what's realized: closes, partial withdrawals and claimed rewards", () => {
    const known = (usd: number) => ({ usd, isApprox: false, isLoading: false })
    // the $4 still claimable isn't realized
    expect(wallet().summary.realizedPnl).toEqual({
      ...known(-80.39),
      parts: {
        closed: known(-112.39),
        withdrawals: known(10),
        rewards: known(22),
      },
    })
  })

  it("has no realized PnL while one of its parts or a position is missing", () => {
    for (const isPending of [true, false]) {
      const missing = { usd: null, isLoading: isPending }
      for (const overrides of [
        { closes: new Map([["0x2", { isPending }]]) },
        { principalHistories: new Map([["0x1", { isPending }]]) },
        { unread: { isLoading: isPending } },
      ] as Partial<Input>[]) {
        expect(wallet(overrides).summary.realizedPnl).toMatchObject(missing)
      }
    }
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
