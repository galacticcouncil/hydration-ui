import { describe, expect, it } from "vitest"

import {
  assetPnlColor,
  flattenDustPnl,
  pnlColor,
  toShownAssetPnl,
  toShownPnl,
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

  it("keeps the percent of a visible PnL", () => {
    for (const usd of [-0.01, 0.01]) {
      expect(flattenDustPnl({ usd, percent: -0.01 }).percent).toBe(-0.01)
    }
  })
})

describe("toShownAssetPnl", () => {
  const pnl = { symbol: "tBTC", isApprox: false }

  it("keeps an amount worth more than a cent, with its sign and colour", () => {
    const gain = { ...pnl, amount: 0.004, usd: 400 }
    expect(toShownAssetPnl(gain)).toEqual({ prefix: "+", value: 0.004 })
    expect(assetPnlColor(gain)).toBeDefined()
    const loss = { ...pnl, amount: -0.004, usd: -400 }
    expect(toShownAssetPnl(loss)).toEqual({ prefix: "", value: -0.004 })
    expect(assetPnlColor(loss)).toBeDefined()
  })

  it("shows an amount worth less than a cent as zero", () => {
    for (const usd of [0.004, -0.004]) {
      const dust = { ...pnl, amount: usd / 1e5, usd }
      expect(toShownAssetPnl(dust)).toEqual({ prefix: "", value: 0 })
      expect(assetPnlColor(dust)).toBeUndefined()
    }
  })
})
