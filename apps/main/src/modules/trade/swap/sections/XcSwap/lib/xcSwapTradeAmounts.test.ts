import { describe, expect, it } from "vitest"

import {
  getRelayFee,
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
    relayFee: 100000000000000n,
    orderCost: 200000000000000n,
    payout: 10000n,
  },
}

describe("getXcSwapTradeAmounts", () => {
  it("scales the output by the destination's decimals, net of the payout fee", () => {
    const amounts = getXcSwapTradeAmounts(trade, {
      sellDecimals: 18,
      destDecimals: 8,
      wethDecimals: 18,
    })

    expect(amounts.amountOut).toBe("2.4999")
  })

  it("receives nothing when the payout fee exceeds the output", () => {
    expect(
      getXcSwapTradeAmounts(
        { ...trade, amountOut: 9999n },
        { sellDecimals: 18, destDecimals: 8, wethDecimals: 18 },
      ).amountOut,
    ).toBe("0")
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

  it("splits relay, ceiling and delivery as WETH", () => {
    const amounts = getXcSwapTradeAmounts(trade, {
      sellDecimals: 18,
      destDecimals: 8,
      wethDecimals: 18,
    })

    expect(amounts.relayFee).toBe("0.0001")
    expect(amounts.maxRelayFee).toBe("0.0003")
    expect(amounts.deliveryFee).toBe("0.0002")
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
    ).toBe("0.024999")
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

describe("getRelayFee", () => {
  it("takes the relay at the moment's gas under the ceiling", () => {
    expect(getRelayFee({ relayFee: 1n, maxRelayFee: 3n })).toBe(1n)
  })

  it("caps a gas spike at the ceiling", () => {
    expect(getRelayFee({ relayFee: 5n, maxRelayFee: 3n })).toBe(3n)
  })
})
