import { describe, expect, it } from "vitest"

import {
  estPnl,
  isolatedLiquidationPrice,
  marginRequired,
  maxSizeForSide,
  pctFromEntry,
  priceFromPct,
  removableMargin,
  sideOf,
} from "@/modules/perps/utils/formulas"

describe("maxSizeForSide", () => {
  const base = {
    maxTradeSzs: ["2.5", "1.5"] as const,
    availableToTrade: ["1000", "500"] as const,
    leverage: 10,
    price: 100,
  }

  it("reads maxTradeSzs for the side", () => {
    expect(
      maxSizeForSide({ ...base, isLong: true, fromAvailable: false }),
    ).toBe(2.5)
    expect(
      maxSizeForSide({ ...base, isLong: false, fromAvailable: false }),
    ).toBe(1.5)
  })

  it("sizes from availableToTrade × leverage / price", () => {
    expect(maxSizeForSide({ ...base, isLong: true, fromAvailable: true })).toBe(
      100,
    )
    expect(
      maxSizeForSide({ ...base, isLong: false, fromAvailable: true }),
    ).toBe(50)
  })

  it("returns 0 without a price", () => {
    expect(
      maxSizeForSide({ ...base, isLong: true, fromAvailable: true, price: 0 }),
    ).toBe(0)
  })
})

describe("isolatedLiquidationPrice", () => {
  // 1 BTC at 100k with 10k margin (10×), maxLeverage 40 → l = 0.0125
  it("long", () => {
    expect(isolatedLiquidationPrice(100_000, 10_000, 1, 1, 40)).toBeCloseTo(
      90_000 / 0.9875,
    )
  })

  it("short", () => {
    expect(isolatedLiquidationPrice(100_000, 10_000, 1, -1, 40)).toBeCloseTo(
      110_000 / 1.0125,
    )
  })

  it("returns null for no size or a non-positive price", () => {
    expect(isolatedLiquidationPrice(100, 10, 0, 1, 40)).toBeNull()
    expect(isolatedLiquidationPrice(100, 200, 1, 1, 40)).toBeNull()
  })
})

describe("marginRequired", () => {
  it("is notional / leverage", () => {
    expect(marginRequired(2, 50, 5)).toBe(20)
  })

  it("is 0 without leverage", () => {
    expect(marginRequired(2, 50, 0)).toBe(0)
  })
})

describe("removableMargin", () => {
  it("keeps the larger of initial margin and 10% of value", () => {
    // value 1000 @ 5× → initial 200 > 100
    expect(removableMargin(500, 1000, 5)).toBe(300)
    // value 1000 @ 20× → initial 50 < 100
    expect(removableMargin(500, 1000, 20)).toBe(400)
  })

  it("floors at 0", () => {
    expect(removableMargin(150, 1000, 5)).toBe(0)
  })
})

describe("pctFromEntry / priceFromPct", () => {
  it("is the signed price change", () => {
    expect(pctFromEntry(110, 100)).toBeCloseTo(0.1)
    expect(pctFromEntry(90, 100)).toBeCloseTo(-0.1)
  })

  it("round-trips", () => {
    expect(priceFromPct(pctFromEntry(123, 100), 100)).toBeCloseTo(123)
    expect(priceFromPct(-0.25, 200)).toBe(150)
  })

  it("is 0 without an entry", () => {
    expect(pctFromEntry(100, 0)).toBe(0)
  })
})

describe("estPnl", () => {
  it("long gains when the price rises", () => {
    expect(estPnl(110, 100, 2, sideOf(true))).toBe(20)
  })

  it("short gains when the price falls", () => {
    expect(estPnl(90, 100, 2, sideOf(false))).toBe(20)
    expect(estPnl(110, 100, 2, -1)).toBe(-20)
  })
})
