import { sum, values } from "remeda"
import { describe, expect, it } from "vitest"

import { type EntryState } from "@/modules/strategies/looper/utils/entryPrice"
import {
  getPnlBreakdown,
  getPnlParts,
  type PrincipalChange,
} from "@/modules/strategies/looper/utils/pnlBreakdown"

const usd = (value: number) => BigInt(Math.round(value * 1e8))
const wad = (value: number) => BigInt(Math.round(value * 1e9)) * 10n ** 9n
const units = (value: number) => BigInt(Math.round(value * 1e8))

const state = (
  size: number,
  debt: number,
  price: number,
  debtPrice = 1,
): EntryState => {
  const nav = size - (debt * debtPrice) / price
  return {
    nav: units(nav),
    leverage: wad(size / nav),
    price: usd(price),
    debtPrice: usd(debtPrice),
  }
}

const live = (now: EntryState, exitCost: number | null = 0) => ({
  ...now,
  closeValue: exitCost === null ? null : Number(now.nav) - exitCost * 1e8,
})

// 1 BTC at $40k and 3x, whose swaps lost 0.01 BTC
const opened: PrincipalChange = {
  held: 0n,
  principal: units(1),
  price: usd(40_000),
  debtPrice: usd(1),
  before: null,
  after: state(2.99, 80_000, 40_000),
}

const partsOf = (
  changes: PrincipalChange[],
  now: ReturnType<typeof live>,
  unit: "usd" | "debt" | "collateral" = "usd",
) => {
  const parts = getPnlParts(changes, now, unit)
  return Object.fromEntries(
    Object.entries(parts).map(([part, value]) => [part, value / 1e8]),
  )
}

const expectParts = (
  parts: Record<string, number>,
  expected: Record<string, number>,
  digits = 0,
) =>
  Object.entries(parts).forEach(([part, value]) =>
    expect(value, part).toBeCloseTo(expected[part] ?? 0, digits),
  )

describe("getPnlParts", () => {
  // at $50k, with 0.001 BTC of interest earned and $100 owed
  const later = state(2.991, 80_100, 50_000)

  it("tells a long's price move, interest and swap costs apart", () => {
    const parts = partsOf([opened], live(later, 0.002))
    expectParts(parts, {
      collateralPrice: 29_900,
      supplyInterest: 50,
      borrowInterest: -100,
      entry: -400,
      exit: -100,
    })
    // what closing pays, minus the $40k that went in
    const closeUsd = (Number(later.nav) / 1e8 - 0.002) * 50_000
    expect(sum(values(parts))).toBeCloseTo(closeUsd - 40_000, 1)
  })

  it("has no exit cost without a quote", () => {
    expect(partsOf([opened], live(later, null)).exit).toBe(0)
  })

  it("adds the parts of the time before a top-up to those after it", () => {
    const topUp: PrincipalChange = {
      held: units(1),
      principal: units(1.5),
      price: usd(50_000),
      debtPrice: usd(1),
      before: later,
      // 2 more BTC for $75k and the 0.5 deposited: $0 of it lost
      after: state(4.991, 155_100, 50_000),
    }
    expectParts(partsOf([opened, topUp], live(state(4.991, 155_100, 51_000))), {
      collateralPrice: 29_900 + 4991,
      supplyInterest: 50,
      borrowInterest: -100,
      entry: -400,
    })
  })

  it("lets a withdrawal take its share of every part along", () => {
    const equity = Number(later.nav) / 1e8
    // the unwind loses 0.01 BTC, then half of the rest is paid out
    const kept = (equity - 0.01) / 2
    const withdrawn: PrincipalChange = {
      held: units(1),
      principal: units(0.5),
      price: usd(50_000),
      debtPrice: usd(1),
      before: later,
      after: state(kept + 0.8, 40_000, 50_000),
    }
    const parts = partsOf([opened, withdrawn], live(withdrawn.after))
    expectParts(parts, {
      collateralPrice: 14_950,
      supplyInterest: 25,
      borrowInterest: -50,
      entry: -200,
      withdrawal: -250,
    })
    // half of the $40k is left as the cost
    expect(sum(values(parts))).toBeCloseTo(kept * 50_000 - 20_000, 1)
  })

  it("counts a yield-bearing collateral's yield in the debt asset, whatever its USD price does", () => {
    const vdot: PrincipalChange = {
      held: 0n,
      principal: units(100),
      price: usd(6),
      debtPrice: usd(4),
      before: null,
      after: state(300, 300, 6, 4),
    }
    // vDOT from 1.5 to 1.6 DOT while DOT halves
    expectParts(
      partsOf([vdot], live(state(300, 301, 3.2, 2)), "debt"),
      { collateralPrice: 30, borrowInterest: -1 },
      4,
    )
  })

  it("puts a short's price move on the asset it owes", () => {
    const short: PrincipalChange = {
      held: 0n,
      principal: units(100),
      price: usd(1),
      debtPrice: usd(50),
      before: null,
      after: state(300, 4, 1, 50),
    }
    expectParts(
      partsOf([short], live(state(300, 4, 1, 45)), "collateral"),
      { debtPrice: 20 },
      4,
    )
  })

  it("starts over after everything was withdrawn", () => {
    const empty = { ...later, nav: 0n }
    const emptied: PrincipalChange = {
      ...opened,
      held: units(1),
      principal: 0n,
      before: later,
      after: empty,
    }
    expectParts(
      partsOf(
        [opened, emptied, { ...opened, before: empty }],
        live(state(2.99, 80_000, 41_000)),
      ),
      { collateralPrice: 2990, entry: -400 },
    )
  })
})

describe("getPnlBreakdown", () => {
  type Row = Parameters<typeof getPnlBreakdown>[0]
  const now = state(2.99, 80_000, 40_010)
  const row = (overrides: Partial<Row> = {}) =>
    ({
      position: { nav: now.nav, leverage: now.leverage },
      costUnit: "usd",
      closeValue: null,
      collateral: { symbol: "tBTC", decimals: 8 },
      debt: { symbol: "HOLLAR" },
      collateralPriceUsd: 40_010,
      debtPriceUsd: 1,
      ...overrides,
    }) as Row

  it("lists only the parts that show, in order", () => {
    const breakdown = getPnlBreakdown(row(), [opened])
    expect(breakdown.map(({ part }) => part)).toEqual([
      "collateralPrice",
      "entry",
    ])
    expect(breakdown[0]!.amount.unit).toBe("usd")
    expect(breakdown[0]!.amount.usd).toBeCloseTo(29.9, 1)
  })

  it("is in the debt asset, with USD next to it, where PnL is", () => {
    const [part] = getPnlBreakdown(row({ costUnit: "debt" }), [opened])
    expect(part!.amount).toMatchObject({ unit: "asset", symbol: "HOLLAR" })
  })
})
