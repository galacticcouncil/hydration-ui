import { describe, expect, it } from "vitest"

import {
  getXcSwapTradeAmounts,
  isXcTradeForAmount,
} from "@/modules/trade/swap/sections/XcSwap/lib/xcSwapTradeAmounts"

// 100 HOLLAR (18 dp) into ZEC (8 dp)
const trade = {
  amountIn: 100_000000000000000000n,
  amountOut: 2_50000000n,
  minAmountOut: 2_00000000n,
  fees: {
    maxRelayFee: 300000000000000n,
    orderCost: 200000000000000n,
    payout: 10000n,
  },
}

describe("getXcSwapTradeAmounts", () => {
  it("scales the outputs by the destination's decimals", () => {
    const amounts = getXcSwapTradeAmounts(trade, {
      sellDecimals: 18,
      destDecimals: 8,
      wethDecimals: 18,
    })

    expect(amounts.amountOut).toBe("2.5")
  })

  it("takes the payout fee off the guaranteed minimum", () => {
    expect(
      getXcSwapTradeAmounts(trade, {
        sellDecimals: 18,
        destDecimals: 8,
        wethDecimals: 18,
      }).minAmountOut,
    ).toBe("1.9999")
  })

  it("adds the relay ceiling and order cost as WETH", () => {
    expect(
      getXcSwapTradeAmounts(trade, {
        sellDecimals: 18,
        destDecimals: 8,
        wethDecimals: 18,
      }).relayFee,
    ).toBe("0.0005")
  })

  it("keeps the payout fee in destination units", () => {
    expect(
      getXcSwapTradeAmounts(trade, {
        sellDecimals: 18,
        destDecimals: 8,
        wethDecimals: 18,
      }).payoutFee,
    ).toBe("0.0001")
  })

  it("prices the destination per sold unit", () => {
    expect(
      getXcSwapTradeAmounts(trade, {
        sellDecimals: 18,
        destDecimals: 8,
        wethDecimals: 18,
      }).price,
    ).toBe("0.025")
  })

  it("has no price for nothing sold", () => {
    expect(
      getXcSwapTradeAmounts(
        { ...trade, amountIn: 0n },
        { sellDecimals: 18, destDecimals: 8, wethDecimals: 18 },
      ).price,
    ).toBeNull()
  })
})

describe("isXcTradeForAmount", () => {
  it("accepts the estimate for the amount in the form", () => {
    expect(isXcTradeForAmount(trade, 100_000000000000000000n)).toBe(true)
  })

  it("rejects an estimate left over from another amount", () => {
    expect(isXcTradeForAmount(trade, 99_000000000000000000n)).toBe(false)
    expect(isXcTradeForAmount(trade, null)).toBe(false)
  })
})
