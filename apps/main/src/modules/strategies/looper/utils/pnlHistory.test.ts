import { describe, expect, it } from "vitest"

import {
  getPnlChartPaint,
  getPnlFigures,
  getVsHoldingFigures,
  mergeCloseChanges,
  selectPnlRange,
  toClosedPnlChartSeries,
  toCost,
  toCostSteps,
  toPnlChartSeries,
  toRealized,
  toVsHoldingChartSeries,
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

  it("prices each deposit in the debt asset at its own block", () => {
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

it("counts a top-up of a stalled unwind as a deposit, not as profit", () => {
  const base = { principal: 100n, price: 2n * USD, debtPrice: USD }
  const steps = toCostSteps([
    { ...base, block: 1n, nav: 100n },
    { ...base, block: 5n, nav: 130n, topUp: 30n },
    {
      ...base,
      block: 9n,
      nav: 0n,
      principal: 0n,
      payout: { collateral: 130n, debt: 0n },
    },
  ])
  expect(steps.map((step) => toCost(step, 0))).toEqual([200, 260, 0])
  expect(toRealized(steps[2], 0)).toBe(0)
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

  it("is the payout above the cost it removed", () => {
    const steps = toCostSteps([deposit, withdraw])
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

  it("adds up across withdrawals and is not undone by a later deposit", () => {
    const steps = toCostSteps([
      { block: 1n, nav: 100n, principal: 100n, price: USD, debtPrice: USD },
      // equity 110, 55 out: principal 50, 5 realized
      { block: 3n, nav: 55n, principal: 50n, price: USD, debtPrice: USD },
      { block: 5n, nav: 155n, principal: 150n, price: USD, debtPrice: USD },
      // equity 160, 80 out: principal 75, 5 realized
      { block: 7n, nav: 80n, principal: 75n, price: USD, debtPrice: USD },
    ])
    expect(steps.map((step) => toRealized(step, 0))).toEqual([0, 5, 5, 10])
  })

  it("realizes what a close paid above the cost, the leftover debt asset included", () => {
    const close = (payout?: { collateral: bigint; debt: bigint }) =>
      toCostSteps(
        [
          deposit,
          {
            block: 9n,
            nav: 0n,
            principal: 0n,
            price: (3n * USD) / 2n,
            debtPrice: 4n * USD,
            payout,
          },
        ],
        "usd",
        { collateral: DECIMALS, debt: 18 },
      )[1]
    const closed = close({ collateral: 98_000_000n, debt: 2n * 10n ** 18n })
    expect(toCost(closed, DECIMALS)).toBe(0)
    // $147 + $8 - $100
    expect(toRealized(closed, DECIMALS)).toBeCloseTo(55, 6)
    expect(toRealized(close(), DECIMALS)).toBe(0)
  })
})

describe("toPnlChartSeries", () => {
  it("gives a 2x long twice the collateral's move, at its deposit price", () => {
    const point = { principal: 10n ** 6n, debtPrice: USD, nonce: 0n }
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

  it("ends at the oracle, as every point before it", () => {
    const point = {
      block: 1n,
      principal: 100n,
      price: USD,
      debtPrice: USD,
      nonce: 0n,
    }
    const series = toPnlChartSeries({
      points: [{ ...point, time: 1, nav: 90n }],
      costs: toCostSteps([{ ...point, nav: 100n }]),
      decimals: 0,
      live: { nav: 120n, principal: 100n, priceUsd: 2 },
      now: NOW,
    })
    expect(series).toMatchObject([
      { usd: -10, percent: -10, navUsd: 90 },
      { usd: 140, percent: 140, nav: 120, navUsd: 240 },
    ])
  })

  it("skips a point without a price instead of showing a total loss", () => {
    const point = {
      block: 1n,
      nav: 90n,
      principal: 100n,
      debtPrice: USD,
      nonce: 0n,
    }
    const seriesAt = (pastPrice: bigint, priceUsd: number) =>
      toPnlChartSeries({
        points: [{ ...point, time: 1, price: pastPrice }],
        costs: toCostSteps([{ ...point, nav: 100n, price: USD }]),
        decimals: 0,
        live: { ...point, priceUsd },
        now: NOW,
      }).map(({ time, percent }) => ({ time, percent }))

    const past = { time: 1000, percent: -10 }
    const live = { time: NOW, percent: -10 }
    expect(seriesAt(USD, 1)).toEqual([past, live])
    expect(seriesAt(USD, 0)).toEqual([past])
    expect(seriesAt(0n, 1)).toEqual([live])
  })

  it("skips a point whose cost isn't known, as a deposit's price is missing", () => {
    const at = (block: bigint, principal: bigint, price = USD) => ({
      time: Number(block),
      block,
      nav: principal,
      principal,
      price,
      debtPrice: USD,
      nonce: 0n,
    })
    const seriesOf = (...changes: ReturnType<typeof at>[]) =>
      toPnlChartSeries({
        points: [...changes, at(8n, 300n)],
        costs: toCostSteps(changes),
        decimals: 0,
        live: { nav: 300n, principal: 300n, priceUsd: 1 },
        now: NOW,
      }).map(({ time }) => time)

    expect(seriesOf(at(1n, 100n), at(5n, 300n, 0n))).toEqual([1000])
    expect(seriesOf(at(1n, 100n, 0n), at(4n, 0n), at(5n, 300n))).toEqual([
      4000,
      5000,
      8000,
      NOW,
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
      nonce: 0n,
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

  it("marks each deposit and withdrawal after the opening one, between the hours", () => {
    const at = (block: bigint, nav: bigint, principal = nav, price = USD) => ({
      time: Number(block),
      block,
      nav,
      principal,
      price,
      debtPrice: USD,
      nonce: 0n,
    })
    const changes = [
      at(1n, 0n),
      at(2n, 100n),
      at(5n, 300n, 300n, 2n * USD),
      // equity 400, 100 out
      at(7n, 300n, 225n, 3n * USD),
    ]
    const series = toPnlChartSeries({
      points: [at(1n, 0n), at(4n, 100n), at(8n, 300n, 225n)],
      changes,
      costs: toCostSteps(changes),
      decimals: 0,
      live: { nav: 300n, principal: 225n, priceUsd: 1 },
      now: NOW,
    })
    expect(series.map(({ time, change }) => [time, change])).toEqual([
      [1000, undefined],
      [2000, undefined],
      [4000, undefined],
      [5000, { time: 5000, kind: "deposit", amount: 200, usd: 400 }],
      [7000, { time: 7000, kind: "withdrawal", amount: 100, usd: 300 }],
      [8000, undefined],
      [NOW, undefined],
    ])
  })
})

describe("toClosedPnlChartSeries", () => {
  const at = (block: bigint, principal: bigint, nav = principal) => ({
    block,
    time: Number(block),
    principal,
    nav,
    price: 2n * USD,
    debtPrice: USD,
    nonce: 0n,
  })
  const seriesOf = (
    points: ReturnType<typeof at>[],
    changes: (ReturnType<typeof at> & {
      payout?: { collateral: bigint; debt: bigint }
    })[],
  ) =>
    toClosedPnlChartSeries({
      points,
      changes,
      costs: toCostSteps(changes),
      decimals: 0,
    })

  it("ends at what the close paid out, in both assets", () => {
    const series = seriesOf(
      [at(1n, 100n), at(2n, 100n, 110n)],
      [
        at(1n, 100n),
        { ...at(3n, 0n), payout: { collateral: 100n, debt: 30n } },
      ],
    )
    expect(series).toMatchObject([
      { time: 1000, usd: 0 },
      { time: 2000, usd: 20, percent: 10 },
      {
        time: 3000,
        usd: 30,
        percent: 15,
        nav: 115,
        navUsd: 230,
        principal: 100,
        principalUsd: 200,
        change: { kind: "withdrawal" },
      },
    ])
  })

  it("counts only the close itself after a partial withdrawal", () => {
    const series = seriesOf(
      [],
      [
        at(1n, 100n),
        at(2n, 50n, 60n),
        { ...at(3n, 0n), payout: { collateral: 55n, debt: 0n } },
      ],
    )
    expect(series.at(-1)).toMatchObject({
      usd: 10,
      navUsd: 110,
      principalUsd: 100,
    })
  })

  it("shows nothing between a close and a re-opening", () => {
    const series = seriesOf(
      [at(3n, 0n), at(5n, 10n)],
      [
        at(1n, 100n),
        { ...at(2n, 0n), payout: { collateral: 90n, debt: 0n } },
        at(4n, 10n),
        { ...at(6n, 0n), payout: { collateral: 11n, debt: 0n } },
      ],
    )
    expect(series.map(({ time, usd }) => [time, usd])).toEqual([
      [1000, 0],
      [2000, -20],
      [4000, 0],
      [5000, 0],
      [6000, 2],
    ])
  })
})

describe("toVsHoldingChartSeries", () => {
  // vDOT/DOT in whole tokens; USD prices, so 1.5 then 1.6 then 1.75 DOT per vDOT
  const at = (
    block: bigint,
    amounts: { nav: bigint; principal: bigint },
    price: bigint,
    debtPrice: bigint,
  ) => ({
    time: Number(block),
    block,
    ...amounts,
    price: price * USD,
    debtPrice: debtPrice * USD,
    nonce: block,
  })
  const opened = at(1n, { nav: 100n, principal: 100n }, 6n, 4n)
  const deposit = at(5n, { nav: 160n, principal: 150n }, 8n, 5n)
  const withdrawal = at(9n, { nav: 80n, principal: 75n }, 7n, 4n)
  const changes = [opened, deposit, withdrawal]
  const toChart = (
    input: Partial<Parameters<typeof toVsHoldingChartSeries>[0]> = {},
  ) =>
    toVsHoldingChartSeries({
      points: [],
      changes,
      costs: toCostSteps(changes, "debt"),
      decimals: 0,
      live: { nav: 82n, principal: 75n, priceUsd: 9, debtPriceUsd: 5 },
      now: NOW,
      ...input,
    })

  it("adds a deposit at its price in the debt asset", () => {
    const [first, second] = toChart()
    expect(first).toEqual({
      time: 1000,
      amount: 0,
      percent: 0,
      nav: 100,
      principal: 100,
      netValue: 150,
      costBasis: 150,
      isLive: false,
    })
    // 160 x 1.6 against 100 x 1.5 + 50 x 1.6
    expect(second).toMatchObject({
      netValue: 256,
      costBasis: 230,
      amount: 26,
      change: { kind: "deposit", amount: 50, usd: 400 },
    })
    expect(second?.percent).toBeCloseTo((26 / 230) * 100)
  })

  it("scales the cost on a withdrawal", () => {
    // 80 x 1.75 against half of 230
    expect(toChart()[2]).toMatchObject({
      netValue: 140,
      costBasis: 115,
      amount: 25,
      change: { kind: "withdrawal", amount: 80, usd: 560 },
    })
  })

  it("ends at the live prices", () => {
    const live = toChart().at(-1)
    expect(live).toMatchObject({ time: NOW, isLive: true, costBasis: 115 })
    // 82 x 1.8
    expect(live?.netValue).toBeCloseTo(147.6)
    expect(live?.amount).toBeCloseTo(32.6)
  })

  it("skips a point, and a live end, without a debt price", () => {
    const series = toChart({
      points: [{ ...deposit, block: 7n, debtPrice: 0n }],
      live: { nav: 82n, principal: 75n, priceUsd: 9, debtPriceUsd: 0 },
    })
    expect(series.map(({ time }) => time)).toEqual([1000, 5000, 9000])
  })
})

describe("getPnlFigures", () => {
  // 100 went in at $1; now worth 120 at $2, of which closing pays 110
  const row = {
    pnl: { usd: 120, percent: 120, isApprox: false },
    nav: 120,
    navUsd: 240,
  }
  const now = { row, principal: 100, costUsd: 100 }

  it("takes the PnL at rest from the position, exit cost included", () => {
    expect(getPnlFigures(now)).toEqual({
      isPast: false,
      pnl: { usd: 120, percent: 120, isApprox: false },
      netValue: { amount: 120, usd: 240 },
      costBasis: { amount: 100, usd: 100 },
    })
  })

  it("is at the oracle on a past point, whose exit cost nobody quoted", () => {
    const point = {
      block: 1n,
      principal: 100n,
      price: USD,
      debtPrice: USD,
      nonce: 0n,
    }
    const [past, live] = toPnlChartSeries({
      points: [{ ...point, time: 1, nav: 90n }],
      costs: toCostSteps([{ ...point, nav: 100n }]),
      decimals: 0,
      live: { nav: 120n, principal: 100n, priceUsd: 2 },
      now: NOW,
    })

    expect(getPnlFigures({ ...now, focused: past })).toEqual({
      isPast: true,
      pnl: { usd: -10, percent: -10, isApprox: false },
      netValue: { amount: 90, usd: 90 },
      costBasis: { amount: 100, usd: 100 },
    })
    expect(getPnlFigures({ ...now, focused: live })).toEqual(getPnlFigures(now))
  })
})

describe("getVsHoldingFigures", () => {
  // 100 vDOT went in at 1.5 DOT; now worth 120 at 1.75, of which closing pays 116
  const now = {
    row: {
      vsHolding: { amount: 53, symbol: "DOT", usd: 212, isApprox: false },
      nav: 120,
      closeValue: 116,
      collateralPriceUsd: 7,
      debtPriceUsd: 4,
      debt: { symbol: "DOT" },
    },
    principal: 100,
    cost: 150,
  }
  const point = {
    time: 1,
    amount: 15,
    percent: 10,
    nav: 110,
    principal: 100,
    netValue: 165,
    costBasis: 150,
    isLive: false,
  }

  it("adds up to the position's vs-holding at rest, exit cost included", () => {
    const figures = getVsHoldingFigures(now)
    expect(figures).toEqual({
      isPast: false,
      vsHolding: { ...now.row.vsHolding, percent: (53 / 150) * 100 },
      netValue: { amount: 120, value: 210 },
      costBasis: { amount: 100, value: 150 },
      exit: -7,
    })
    expect(210 - 150 - 7).toBe(figures.vsHolding?.amount)
  })

  it("has no exit cost without a quote to close", () => {
    const row = { ...now.row, closeValue: null }
    expect(getVsHoldingFigures({ ...now, row }).exit).toBeNull()
  })

  it("takes a past point's figures, and the position's on the live one", () => {
    expect(getVsHoldingFigures({ ...now, focused: point })).toEqual({
      isPast: true,
      vsHolding: {
        amount: 15,
        percent: 10,
        symbol: "DOT",
        usd: 60,
        isApprox: false,
      },
      netValue: { amount: 110, value: 165 },
      costBasis: { amount: 100, value: 150 },
      exit: null,
    })
    expect(
      getVsHoldingFigures({ ...now, focused: { ...point, isLive: true } }),
    ).toEqual(getVsHoldingFigures(now))
  })

  it("shows no percent for dust", () => {
    const focused = { ...point, amount: 0.001, percent: 0.01 }
    expect(getVsHoldingFigures({ ...now, focused }).vsHolding?.percent).toBe(0)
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
    isLive: time === NOW,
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

  it("keeps a month's cost changes, whatever their hour", () => {
    const change = { time: 0, kind: "deposit", amount: 1, usd: 1 } as const
    const changed = { ...at(NOW - 30.5 * HOUR), change }
    const shown = selectPnlRange(
      [...series, changed].sort((a, b) => a.time - b.time),
      "month",
    )
    expect(shown).toContain(changed)
  })
})

describe("mergeCloseChanges", () => {
  const at = (time: number, isChange = false) => ({
    time,
    usd: 1,
    percent: 1,
    nav: 1,
    navUsd: 1,
    principal: 1,
    principalUsd: 1,
    isLive: false,
    ...(isChange && {
      change: { time, kind: "deposit", amount: 1, usd: 1 } as const,
    }),
  })
  const merge = (...points: ReturnType<typeof at>[]) =>
    mergeCloseChanges(points).map(({ time, changes }) => [
      time,
      changes.map((change) => change.time),
    ])

  it("puts changes within a marker's width on the last one, in order", () => {
    expect(
      merge(
        at(0),
        at(500, true),
        at(510),
        at(520, true),
        at(560, true),
        at(1000),
      ),
    ).toEqual([
      [0, []],
      [520, [500, 520]],
      [560, [560]],
      [1000, []],
    ])
  })

  it("leaves out the points a marker hides, but not the chart's ends", () => {
    expect(
      merge(
        at(0),
        at(10, true),
        at(480),
        at(499),
        at(500, true),
        at(510),
        at(520),
        at(1000),
      ).map(([time]) => time),
    ).toEqual([0, 10, 480, 500, 520, 1000])
  })

  it("keeps markers apart along a run of close changes", () => {
    // 20 apart, with a marker 30 wide
    const run = [400, 420, 440, 460].map((time) => at(time, true))
    expect(merge(at(0), ...run, at(1000))).toEqual([
      [0, []],
      [420, [400, 420]],
      [460, [440, 460]],
      [1000, []],
    ])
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
