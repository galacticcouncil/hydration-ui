import { describe, expect, it } from "vitest"

import {
  getIceBuySellAmount,
  getSellAmountToValidate,
} from "@/modules/trade/swap/sections/XcSwap/lib/iceAmounts"

describe("getIceBuySellAmount", () => {
  it("pads the quoted sell amount by slippage", () => {
    expect(getIceBuySellAmount("99.8", 1)).toBe("100.798")
  })
})

describe("getSellAmountToValidate", () => {
  it("pads only an ICE buy", () => {
    expect(getSellAmountToValidate("99.8", 1, true)).toBe("100.798")
    expect(getSellAmountToValidate("99.8", 1, false)).toBe("99.8")
  })
})
