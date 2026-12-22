import { describe, expect, it } from "vitest"

import {
  flattenDustPnl,
  pnlAmountColor,
  pnlColor,
  toShownPnl,
  toShownPnlAmount,
} from "@/modules/strategies/looper/utils/pnl"

describe("toShownPnl", () => {
  it("shows what rounds to zero without a sign or a colour", () => {
    for (const pnl of [0, -0, -0.004, 0.004]) {
      // toEqual tells -0 from 0
      expect(toShownPnl(pnl)).toEqual({ prefix: "", value: 0 })
      expect(pnlColor(pnl)).toBeUndefined()
    }
  })

  it("keeps the sign and the colour of a gain and a loss", () => {
    expect(toShownPnl(1.239)).toEqual({ prefix: "+", value: 1.24 })
    expect(toShownPnl(-0.01)).toEqual({ prefix: "", value: -0.01 })
    expect(pnlColor(0.01)).toBeDefined()
    expect(pnlColor(-0.01)).toBeDefined()
  })
})

describe("flattenDustPnl", () => {
  it("zeroes the percent of a PnL that shows as $0.00", () => {
    expect(flattenDustPnl({ usd: -0.004, percent: -0.008 }).percent).toBe(0)
    expect(flattenDustPnl({ usd: 0.004, percent: 12 }).percent).toBe(0)
  })

  it("keeps the percent of a visible or unpriced PnL", () => {
    for (const usd of [-0.01, 0.01, null]) {
      expect(flattenDustPnl({ usd, percent: -0.01 }).percent).toBe(-0.01)
    }
  })
})

describe("toShownPnlAmount", () => {
  it("keeps an asset amount worth more than a cent, with its sign and colour", () => {
    const gain = {
      unit: "asset",
      amount: 0.004,
      symbol: "tBTC",
      usd: 400,
    } as const
    expect(toShownPnlAmount(gain)).toEqual({ prefix: "+", value: 0.004 })
    expect(pnlAmountColor(gain)).toBeDefined()
    const loss = { ...gain, amount: -0.004, usd: -400 }
    expect(toShownPnlAmount(loss)).toEqual({ prefix: "", value: -0.004 })
    expect(pnlAmountColor(loss)).toBeDefined()
  })

  it("shows an asset amount worth less than a cent as zero", () => {
    for (const usd of [0.004, -0.004]) {
      const dust = {
        unit: "asset",
        amount: usd / 1e5,
        symbol: "tBTC",
        usd,
      } as const
      expect(toShownPnlAmount(dust)).toEqual({ prefix: "", value: 0 })
      expect(pnlAmountColor(dust)).toBeUndefined()
    }
  })

  it("keeps an unpriced asset amount as it is", () => {
    const unpriced = {
      unit: "asset",
      amount: 0.004,
      symbol: "tBTC",
      usd: null,
    } as const
    expect(toShownPnlAmount(unpriced)).toEqual({ prefix: "+", value: 0.004 })
    expect(pnlAmountColor(unpriced)).toBeDefined()
  })

  it("rounds a USD PnL to the cent", () => {
    expect(toShownPnlAmount({ unit: "usd", usd: 1.239 })).toEqual({
      prefix: "+",
      value: 1.24,
    })
    expect(pnlAmountColor({ unit: "usd", usd: 0.004 })).toBeUndefined()
    expect(toShownPnlAmount({ unit: "usd", usd: null })).toEqual({
      prefix: "",
      value: 0,
    })
  })
})
