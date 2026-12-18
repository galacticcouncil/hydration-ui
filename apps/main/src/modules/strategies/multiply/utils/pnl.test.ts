import { describe, expect, it } from "vitest"

import { pnlColor, toShownPnl } from "@/modules/strategies/multiply/utils/pnl"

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
