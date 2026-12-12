import { describe, expect, it } from "vitest"

import {
  adjustedLiquidationPrice,
  getAdjustMarginCta,
  marginDelta,
} from "@/modules/perps/utils/adjustMargin"

describe("getAdjustMarginCta", () => {
  it("asks for an amount when empty or zero", () => {
    expect(getAdjustMarginCta(0, 100)).toBe("enterAmount")
    expect(getAdjustMarginCta(NaN, 100)).toBe("enterAmount")
  })

  it("blocks an amount over what's available", () => {
    expect(getAdjustMarginCta(100.01, 100)).toBe("exceedsAvailable")
    expect(getAdjustMarginCta(1, 0)).toBe("exceedsAvailable")
  })

  it("offers the review up to and including the available amount", () => {
    expect(getAdjustMarginCta(100, 100)).toBe("review")
  })
})

describe("marginDelta", () => {
  it("is signed by direction", () => {
    expect(marginDelta("add", 25)).toBe(25)
    expect(marginDelta("remove", 25)).toBe(-25)
  })
})

describe("adjustedLiquidationPrice", () => {
  const long = {
    isLong: true,
    size: 0.06,
    entryPx: 61_000,
    margin: 90,
    pnl: -2,
    maxLeverage: 40,
    liquidationPx: null,
  }

  it("prices from entry with the margin net of unrealized PnL", () => {
    // (entry − (margin − pnl) / size) / (1 − 1 / (2 × maxLeverage))
    const expected = (61_000 - 92 / 0.06) / (1 - 1 / 80)
    expect(adjustedLiquidationPrice({ ...long, delta: 0 })).toBeCloseTo(
      expected,
      6,
    )
  })

  it("keeps Hyperliquid's price when nothing moves", () => {
    expect(
      adjustedLiquidationPrice({ ...long, liquidationPx: 59_782, delta: 0 }),
    ).toBe(59_782)
  })

  it("shifts Hyperliquid's price by the same amount as the formula", () => {
    const fromEntry =
      adjustedLiquidationPrice({ ...long, delta: 10 })! -
      adjustedLiquidationPrice({ ...long, delta: 0 })!
    const shifted =
      adjustedLiquidationPrice({ ...long, liquidationPx: 59_782, delta: 10 })! -
      59_782
    expect(shifted).toBeCloseTo(fromEntry, 6)
  })

  it("moves a long's price down when adding and up when removing", () => {
    const at = (delta: number) =>
      adjustedLiquidationPrice({ ...long, liquidationPx: 59_782, delta })!
    expect(at(10)).toBeLessThan(59_782)
    expect(at(-10)).toBeGreaterThan(59_782)
    expect(59_782 - at(10)).toBeCloseTo(10 / 0.06 / (1 - 1 / 80), 6)
  })

  it("moves a short's price up when adding", () => {
    const short = { ...long, isLong: false, liquidationPx: 63_000 }
    const added = adjustedLiquidationPrice({ ...short, delta: 10 })!
    expect(added - 63_000).toBeCloseTo(10 / 0.06 / (1 + 1 / 80), 6)
  })

  it("has no price once a long's margin covers its whole value", () => {
    expect(
      adjustedLiquidationPrice({
        ...long,
        liquidationPx: 59_782,
        delta: 1_000_000,
      }),
    ).toBeNull()
    expect(adjustedLiquidationPrice({ ...long, delta: 1_000_000 })).toBeNull()
  })
})
