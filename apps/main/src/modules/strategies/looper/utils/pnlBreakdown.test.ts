import { sum, values } from "remeda"
import { describe, expect, it } from "vitest"

import { type EntryState } from "@/modules/strategies/looper/utils/entryPrice"
import { type LoopKind } from "@/modules/strategies/looper/utils/loops"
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
  kind: LoopKind = "directional",
) => {
  const parts = getPnlParts(changes, now, kind)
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

  it("doesn't count what was sent to a stalled withdrawal as its gain", () => {
    // $10k sent at $50k repays debt, then half of everything is paid out
    const kept = (Number(later.nav) / 1e8 + 0.2) / 2
    const withdrawn: PrincipalChange = {
      held: units(1),
      principal: units(0.5),
      price: usd(50_000),
      debtPrice: usd(1),
      before: later,
      after: state(kept + 0.8, 40_000, 50_000),
      topUps: [{ topUp: units(0.2), price: usd(50_000), debtPrice: usd(1) }],
    }
    const parts = partsOf([opened, withdrawn], live(withdrawn.after))
    expect(parts.withdrawal).toBeCloseTo(0, 0)
    expect(sum(values(parts))).toBeCloseTo(kept * 50_000 - 25_000, 1)
  })

  const vdot: PrincipalChange = {
    held: 0n,
    principal: units(100),
    price: usd(10),
    debtPrice: usd(5),
    before: null,
    after: state(300, 400, 10, 5),
  }

  it("tells a vDOT loop's yield from DOT's own price move", () => {
    // 1% of yield at 3x, less the exit cost that leaves 100 vDOT to pay out
    const now = state(300, 400, 8.08, 4)
    const parts = partsOf([vdot], { ...now, closeValue: 100e8 }, "yield")
    expectParts(parts, { collateralPrice: 24, debtPrice: -200, exit: -16 }, 4)
    expect(sum(values(parts))).toBeCloseTo(-192, 4)
  })

  it("splits a stable loop the same way, so a dip in the debt asset stays small", () => {
    const stable: PrincipalChange = {
      held: 0n,
      principal: units(1000),
      price: usd(1),
      debtPrice: usd(1),
      before: null,
      after: state(10_000, 9000, 1),
    }
    // the share price grows 0.1% while the debt asset falls to $0.999
    const parts = partsOf(
      [stable],
      live(state(10_000, 9000, 0.999999, 0.999)),
      "yield",
    )
    expectParts(parts, { collateralPrice: 9.99, debtPrice: -1 }, 3)
    expect(sum(values(parts))).toBeCloseTo(8.99, 3)
  })

  it("values what is left of each deposit against the debt asset's price then", () => {
    const toppedUp: PrincipalChange = {
      held: units(100),
      principal: units(200),
      price: usd(8),
      debtPrice: usd(4),
      before: state(300, 400, 8, 4),
      after: state(600, 800, 8, 4),
    }
    const withdrawn: PrincipalChange = {
      held: units(200),
      principal: units(100),
      price: usd(8),
      debtPrice: usd(4),
      before: toppedUp.after,
      after: state(300, 400, 8, 4),
    }
    // 100 DOT that cost $500 and 100 DOT that cost $400, now at $3
    const parts = partsOf(
      [vdot, toppedUp, withdrawn],
      live(state(300, 400, 6, 3)),
      "yield",
    )
    expectParts(parts, { debtPrice: -300 }, 4)
  })

  it("tells a short's own collateral from the asset it owes", () => {
    // 1000 EURC at $1.0939 and 3x, short 437.56 DOT at $5
    const short: PrincipalChange = {
      held: 0n,
      principal: units(1000),
      price: usd(1.0939),
      debtPrice: usd(5),
      before: null,
      after: state(3000, 437.56, 1.0939, 5),
    }
    const parts = partsOf([short], live(state(3000, 437.56, 1.0697, 4.9)))
    expectParts(parts, { collateralPrice: -72.6, debtPrice: 43.756 }, 3)
    expect(sum(values(parts))).toBeCloseTo(-28.844, 3)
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

describe("getPnlParts of a liquidation", () => {
  // at $32k, $40k is repaid for 5% more in collateral
  const after = state(1.6775, 40_000, 32_000)
  const liquidated = (beforePrice: number): PrincipalChange => ({
    ...opened,
    held: opened.principal,
    before: state(2.99, 80_000, beforePrice),
    after,
    repaidBy: "liquidation",
  })
  const expected = { collateralPrice: -23_920, entry: -400, liquidation: -2000 }

  it("has its cost apart from interest", () => {
    expectParts(partsOf([opened, liquidated(32_000)], live(after)), expected)
  })

  it("leaves out the price move in its own block", () => {
    expectParts(partsOf([opened, liquidated(33_000)], live(after)), expected)
  })

  it("counts a repayment by someone else as a gain", () => {
    const repaid: PrincipalChange = {
      ...liquidated(40_000),
      after: state(2.99, 79_000, 40_000),
      repaidBy: "repayment",
    }
    expectParts(partsOf([opened, repaid], live(repaid.after)), {
      entry: -400,
      repayment: 1000,
    })
  })
})

describe("getPnlBreakdown", () => {
  type Row = Parameters<typeof getPnlBreakdown>[0]
  const now = state(2.99, 80_000, 40_010)
  const row = {
    position: { nav: now.nav, leverage: now.leverage },
    kind: "directional",
    closeValue: null,
    collateral: { symbol: "tBTC", decimals: 8 },
    collateralPriceUsd: 40_010,
    debtPriceUsd: 1,
  } as Row

  it("lists only the parts that show, in order", () => {
    const breakdown = getPnlBreakdown(row, [opened])
    expect(breakdown.map(({ part }) => part)).toEqual([
      "collateralPrice",
      "entry",
    ])
    expect(breakdown[0]!.usd).toBeCloseTo(29.9, 1)
  })

  it("is empty when a price it splits by is missing, now or at a change", () => {
    const unpriced = { ...opened, after: { ...opened.after, debtPrice: 0n } }
    for (const kind of ["yield", "directional"] as const) {
      const breakdown = (change: PrincipalChange, debtPriceUsd: number) =>
        getPnlBreakdown({ ...row, kind, debtPriceUsd }, [change])
      expect(breakdown(opened, 1)).not.toEqual([])
      expect(breakdown(opened, 0)).toEqual([])
      expect(breakdown(unpriced, 1)).toEqual([])
    }
  })
})
