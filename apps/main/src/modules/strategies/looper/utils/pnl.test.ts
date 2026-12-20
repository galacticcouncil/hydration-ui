import { describe, expect, it } from "vitest"

import {
  flattenDustPnl,
  pnlColor,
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

  it("keeps the percent of a visible or unpriced PnL", () => {
    for (const usd of [-0.01, 0.01, null]) {
      expect(flattenDustPnl({ usd, percent: -0.01 }).percent).toBe(-0.01)
    }
  })
})
