import { describe, expect, it } from "vitest"

import {
  floorTo,
  formatSizeInput,
  percentFromSize,
  sizeFromPercent,
  spotMaxSize,
  toBaseSize,
} from "@/modules/perps/components/PerpsOrderTicket.utils"

describe("floorTo", () => {
  it("floors to the given decimals", () => {
    expect(floorTo(1.23456, 3)).toBe(1.234)
    expect(floorTo(0.99999, 0)).toBe(0)
  })

  it("keeps exact values despite float error", () => {
    expect(floorTo(0.29, 2)).toBe(0.29)
  })

  it("is 0 for non-positive or non-finite input", () => {
    expect(floorTo(-1, 2)).toBe(0)
    expect(floorTo(Infinity, 2)).toBe(0)
  })
})

describe("toBaseSize", () => {
  it("passes base sizes through", () => {
    expect(toBaseSize("0.5", "base", 100)).toBe(0.5)
  })

  it("divides a USDC size by the price", () => {
    expect(toBaseSize("50", "quote", 100)).toBe(0.5)
    expect(toBaseSize("50", "quote", 0)).toBe(0)
  })

  it("treats an empty input as 0", () => {
    expect(toBaseSize("", "base", 100)).toBe(0)
  })
})

describe("formatSizeInput", () => {
  it("floors a base size to szDecimals and trims zeros", () => {
    expect(formatSizeInput(0.123456, "base", 100, 4)).toBe("0.1234")
    expect(formatSizeInput(1.5, "base", 100, 4)).toBe("1.5")
    expect(formatSizeInput(3.9, "base", 100, 0)).toBe("3")
    expect(formatSizeInput(30, "base", 100, 0)).toBe("30")
  })

  it("shows USDC as the floored base size times price, in cents", () => {
    expect(formatSizeInput(0.123456, "quote", 60_000, 4)).toBe("7404")
    expect(formatSizeInput(0.0001234, "quote", 60_123.45, 5)).toBe("7.21")
  })

  it("is empty for a zero size", () => {
    expect(formatSizeInput(0, "base", 100, 4)).toBe("")
  })
})

describe("sizeFromPercent", () => {
  it("takes the percent of max, floored to szDecimals", () => {
    expect(sizeFromPercent(50, 0.0333, "base", 100, 3)).toBe("0.016")
    expect(sizeFromPercent(100, 2.5, "base", 100, 0)).toBe("2")
  })

  it("is empty at 0%", () => {
    expect(sizeFromPercent(0, 2, "base", 100, 2)).toBe("")
  })
})

describe("percentFromSize", () => {
  it("is the whole percent of max", () => {
    expect(percentFromSize(0.5, 2)).toBe(25)
    expect(percentFromSize(0.333, 1)).toBe(33)
  })

  it("is capped at 100 and 0 without a max", () => {
    expect(percentFromSize(3, 2)).toBe(100)
    expect(percentFromSize(1, 0)).toBe(0)
  })
})

describe("spotMaxSize", () => {
  const input = {
    baseBalance: 5,
    quoteBalance: 1030,
    price: 100,
    slippagePct: 3,
  }

  it("is the base balance for a sell", () => {
    expect(spotMaxSize({ ...input, isBuy: false, isMarket: true })).toBe(5)
  })

  it("is the quote balance at the limit price for a limit buy", () => {
    expect(spotMaxSize({ ...input, isBuy: true, isMarket: false })).toBe(10.3)
  })

  it("leaves room for slippage on a market buy", () => {
    expect(spotMaxSize({ ...input, isBuy: true, isMarket: true })).toBeCloseTo(
      10,
    )
  })

  it("is 0 without a price", () => {
    expect(
      spotMaxSize({ ...input, price: 0, isBuy: true, isMarket: false }),
    ).toBe(0)
  })
})
