import { describe, expect, it } from "vitest"

import { getIceBuySellAmount } from "@/modules/trade/swap/sections/XcSwap/lib/iceAmounts"

describe("getIceBuySellAmount", () => {
  it("pads the quoted sell amount by slippage", () => {
    expect(getIceBuySellAmount("99.8", 1)).toBe("100.798")
  })
})
