import { describe, expect, it } from "vitest"

import {
  getPnlChartPaint,
  selectPnlRange,
  toCost,
  toCostSteps,
  toPnlChartSeries,
  toRealized,
} from "@/modules/strategies/looper/utils/pnlHistory"

const USD = 10n ** 8n
const NOW = Date.parse("2026-12-18T15:20:00Z")

describe("toCostSteps", () => {
  it("adds each deposit at its own price and scales the cost on a withdrawal", () => {
    expect(
      toCostSteps([
        { block: 1n, nav: 100n, principal: 100n, price: 2n, debtPrice: USD },
        { block: 5n, nav: 150n, principal: 150n, price: 4n, debtPrice: USD },
        { block: 9n, nav: 75n, principal: 75n, price: 1000n, debtPrice: USD },
      ]),
    ).toMatchObject([
      { block: 1n, cost: 200n },
      { block: 5n, cost: 400n },
      { block: 9n, cost: 200n },
    ])
  })

  it("prices each deposit in the debt asset at its own block, for a yield-bearing loop", () => {
    // vDOT/DOT: 100 vDOT at 1.5 DOT, 50 more at 1.6 DOT, then half withdrawn
    const steps = toCostSteps(
      [
        { block: 1n, principal: 100n, price: 6n * USD, debtPrice: 4n * USD },
        { block: 5n, principal: 150n, price: 8n * USD, debtPrice: 5n * USD },
        { block: 9n, principal: 75n, price: 9n * USD, debtPrice: 5n * USD },
      ].map((change) => ({ ...change, nav: change.principal })),
      "debt",
    )
    expect(steps.map((step) => toCost(step, 0))).toEqual([150, 230, 115])
  })
})

describe("realized PnL", () => {
  // 3.lark-like stable loop: 100 deposited, 40 withdrawn at an equity of 101.7
  // after the unwind; the contract keeps principal x (equity - payout) / equity
  const DECIMALS = 6
  const deposit = {
    block: 1n,
    nav: 100_000_000n,
    principal: 100_000_000n,
    price: USD,
    debtPrice: USD,
  }
  const withdraw = {
    block: 9n,
    nav: 61_700_000n,
    principal: (100_000_000n * 61_700_000n) / 101_700_000n,
    price: USD,
    debtPrice: USD,
  }

  it("is the payout above the principal it removed, in the collateral", () => {
    const steps = toCostSteps([deposit, withdraw], "collateral")
    expect(toRealized(steps[0], DECIMALS)).toBe(0)
    // 40 x 1.7 / 101.7
    expect(toRealized(steps[1], DECIMALS)).toBeCloseTo(0.6686, 4)
    expect(toCost(steps[1], DECIMALS)).toBeCloseTo(60.6686, 4)
  })

  it("values a long's payout in USD at its block, against the USD cost it removed", () => {
    // 1 deposited at $3000; at $3300 a 2x long is worth 1.0909, and 0.5 comes out
    const steps = toCostSteps([
      {
        ...deposit,
        nav: 1_000_000n,
        principal: 1_000_000n,
        price: 3000n * USD,
      },
      {
        ...withdraw,
        nav: 590_909n,
        principal: (1_000_000n * 590_909n) / 1_090_909n,
        price: 3300n * USD,
      },
    ])
    // 0.5 x $3300 - $3000 x 0.5 / 1.0909, the share of the $600 gain taken out
    expect(toRealized(steps[1], DECIMALS)).toBeCloseTo(275, 1)
  })

  it("counts a yield-bearing loop's realized PnL in the debt asset", () => {
    // 100 vDOT at 1.5 DOT; at 1.6 DOT half of an equity of 102 vDOT comes out
    const steps = toCostSteps(
      [
        {
          block: 1n,
          nav: 100n,
          principal: 100n,
          price: 6n * USD,
          debtPrice: 4n * USD,
        },
        {
          block: 9n,
          nav: 51n,
          principal: 50n,
          price: 8n * USD,
          debtPrice: 5n * USD,
        },
      ],
      "debt",
    )
    // 51 x 1.6 - 150 / 2
    expect(toRealized(steps[1], 0)).toBeCloseTo(6.6, 6)
  })

  it("adds up across withdrawals and is not undone by a later deposit", () => {
    const steps = toCostSteps(
      [
        { block: 1n, nav: 100n, principal: 100n, price: USD, debtPrice: USD },
        // equity 110, 55 out: principal 50, 5 realized
        { block: 3n, nav: 55n, principal: 50n, price: USD, debtPrice: USD },
        { block: 5n, nav: 155n, principal: 150n, price: USD, debtPrice: USD },
        // equity 160, 80 out: principal 75, 5 realized
        { block: 7n, nav: 80n, principal: 75n, price: USD, debtPrice: USD },
      ],
      "collateral",
    )
    expect(steps.map((step) => toRealized(step, 0))).toEqual([0, 5, 5, 10])
  })

  it("realizes nothing on a close, whose payout the state does not tell", () => {
    const steps = toCostSteps(
      [deposit, { ...withdraw, nav: 0n, principal: 0n }],
      "collateral",
    )
    expect(toRealized(steps[1], DECIMALS)).toBe(0)
    expect(toCost(steps[1], DECIMALS)).toBe(0)
  })
})

describe("toPnlChartSeries", () => {
  it("gives a 2x long twice the collateral's move, at its deposit price", () => {
    const point = { principal: 10n ** 6n, debtPrice: USD }
    const deposit = { ...point, nav: 10n ** 6n }
    const series = toPnlChartSeries({
      points: [
        { ...point, time: 3600, block: 1n, nav: 10n ** 6n, price: 3000n * USD },
        // 2 held at $3150, $3000 owed
        {
          ...point,
          time: 7200,
          block: 9n,
          nav: 1_047_619n,
          price: 3150n * USD,
        },
      ],
      costs: toCostSteps([{ ...deposit, block: 1n, price: 3000n * USD }]),
      decimals: 6,
      // 2 held at $3300, $3000 owed
      live: { ...point, nav: 1_090_909n, priceUsd: 3300 },
      now: NOW,
    })

    expect(series.map(({ time }) => time)).toEqual([3_600_000, 7_200_000, NOW])
    expect(series.map(({ principalUsd }) => principalUsd)).toEqual([
      3000, 3000, 3000,
    ])
    expect(series[0]).toMatchObject({
      usd: 0,
      percent: 0,
      nav: 1,
      principal: 1,
    })
    expect(series[1]?.usd).toBeCloseTo(300, 1)
    expect(series[1]?.percent).toBeCloseTo(10, 1)
    expect(series[2]?.usd).toBeCloseTo(600, 1)
    expect(series[2]?.percent).toBeCloseTo(20, 1)
  })

  it("without costs, values the cost basis at each point's own price", () => {
    const series = toPnlChartSeries({
      points: [
        {
          time: 1,
          block: 1n,
          nav: 90n,
          principal: 100n,
          price: USD,
          debtPrice: USD,
        },
      ],
      costs: null,
      decimals: 0,
      live: { nav: 120n, principal: 100n, priceUsd: 0.5 },
      now: NOW,
    })
    expect(series).toMatchObject([
      { usd: -10, percent: -10, principalUsd: 100 },
      { usd: 10, percent: 20, principalUsd: 50 },
    ])
  })

  it("ends on what closing now pays, keeping the net value at the oracle", () => {
    const series = toPnlChartSeries({
      points: [
        {
          time: 1,
          block: 1n,
          nav: 90n,
          principal: 100n,
          price: USD,
          debtPrice: USD,
        },
      ],
      costs: toCostSteps([
        { block: 1n, nav: 100n, principal: 100n, price: USD, debtPrice: USD },
      ]),
      decimals: 0,
      live: { nav: 120n, principal: 100n, priceUsd: 2, closeValue: 110 },
      now: NOW,
    })
    expect(series).toMatchObject([
      { usd: -10, percent: -10, navUsd: 90 },
      { usd: 120, percent: 120, nav: 120, navUsd: 240 },
    ])
  })

  it("uses the cost basis as it was at each point's block", () => {
    const at = (block: bigint, principal: bigint) => ({
      time: Number(block),
      block,
      nav: principal,
      principal,
      price: USD,
      debtPrice: USD,
    })
    const changes = [at(1n, 100n), at(5n, 300n)]
    const series = toPnlChartSeries({
      points: [at(1n, 100n), at(4n, 100n), at(5n, 300n), at(8n, 300n)],
      costs: toCostSteps(changes),
      decimals: 0,
      live: { nav: 300n, principal: 300n, priceUsd: 1 },
      now: NOW,
    })
    expect(series.map(({ principalUsd }) => principalUsd)).toEqual([
      100, 100, 300, 300, 300,
    ])
    expect(series.every(({ usd }) => usd === 0)).toBe(true)
  })
})

describe("selectPnlRange", () => {
  const HOUR = 3_600_000
  const at = (time: number) => ({
    time,
    usd: 1,
    percent: 1,
    nav: 1,
    navUsd: 1,
    principal: 1,
    principalUsd: 1,
  })
  const start = NOW - 240 * HOUR
  const series = [
    ...Array.from({ length: 240 }, (_, i) =>
      at(Math.ceil(start / HOUR + i) * HOUR - 180_000),
    ),
    at(NOW),
  ]

  it("keeps every hour of a day and a week", () => {
    for (const [range, hours] of [
      ["day", 24],
      ["week", 168],
    ] as const) {
      const shown = selectPnlRange(series, range)
      expect(shown).toEqual(series.slice(-shown.length))
      expect(Math.abs(shown.length - hours)).toBeLessThanOrEqual(1)
    }
  })

  it("keeps one point a day of a month, with its first and the live one", () => {
    const shown = selectPnlRange(series, "month")
    expect(shown[0]).toBe(series[0])
    expect(shown.at(-1)).toBe(series.at(-1))
    expect(
      shown.slice(1, -1).map(({ time }) => new Date(time).toISOString()),
    ).toEqual(
      ["08", "09", "10", "11", "12", "13", "14", "15", "16", "17"].map(
        (day) => `2026-12-${day}T23:57:00.000Z`,
      ),
    )
  })
})

describe("getPnlChartPaint", () => {
  it("splits line and area at zero when the range crosses it", () => {
    const paint = getPnlChartPaint([0, 30, -10])
    expect(paint).toMatchObject({
      baseline: 0,
      lineSplit: 0.75,
      areaSplit: 0.75,
      aboveOpacity: 0.4,
    })
    expect(paint.belowOpacity).toBeCloseTo(0.4 / 3)
  })

  it("rests a gain that stays clear of zero just under its low", () => {
    const paint = getPnlChartPaint([100, 120])
    expect(paint).toMatchObject({
      baseline: 97,
      lineSplit: 1,
      areaSplit: 1,
      belowOpacity: 0,
    })
  })

  it("hangs a loss that stays clear of zero from just over its high", () => {
    const paint = getPnlChartPaint([-100, -120])
    expect(paint).toMatchObject({
      baseline: -97,
      lineSplit: 0,
      areaSplit: 0,
      aboveOpacity: 0,
    })
  })

  it("is all loss or all gain for a position that only starts at zero", () => {
    expect(getPnlChartPaint([0, -10, -8]).lineSplit).toBe(0)
    expect(getPnlChartPaint([0, 10, 8]).lineSplit).toBe(1)
  })

  it("never moves the baseline past zero", () => {
    expect(getPnlChartPaint([1, 101]).baseline).toBe(0)
    expect(getPnlChartPaint([-1, -101]).baseline).toBe(0)
  })

  it("stays finite for a flat line", () => {
    expect(getPnlChartPaint([0, 0])).toEqual({
      baseline: 0,
      lineSplit: 1,
      areaSplit: 0,
      aboveOpacity: 0,
      belowOpacity: 0,
    })
  })
})
