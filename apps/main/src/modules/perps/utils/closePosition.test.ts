import { describe, expect, it } from "vitest"

import {
  getCloseCta,
  getCloseOrderSize,
  isFullClose,
} from "@/modules/perps/utils/closePosition"

const valid = {
  size: 0.025,
  positionSize: 0.05,
  price: 75000,
  isLimit: false,
  limitPrice: 0,
}

describe("getCloseCta", () => {
  it("offers the review for a valid partial close", () => {
    expect(getCloseCta(valid)).toBe("review")
  })

  it("asks for a size first", () => {
    expect(getCloseCta({ ...valid, size: 0, isLimit: true })).toBe("enterSize")
  })

  it("rejects more than the position", () => {
    expect(getCloseCta({ ...valid, size: 0.051 })).toBe("exceedsPosition")
  })

  it("asks for a limit price on a limit close", () => {
    expect(getCloseCta({ ...valid, isLimit: true })).toBe("enterPrice")
    expect(getCloseCta({ ...valid, isLimit: true, limitPrice: 76000 })).toBe(
      "review",
    )
  })

  it("holds a partial close to the $10 minimum", () => {
    expect(getCloseCta({ ...valid, size: 0.0001 })).toBe("minimum")
  })

  it("always offers a full close, however small", () => {
    expect(getCloseCta({ ...valid, size: 0.0001, positionSize: 0.0001 })).toBe(
      "review",
    )
  })
})

describe("isFullClose", () => {
  it("treats float noise at the full size as the whole position", () => {
    expect(isFullClose(0.1 + 0.2, 0.3)).toBe(true)
    expect(isFullClose(0.29, 0.3)).toBe(false)
  })
})

describe("getCloseOrderSize", () => {
  it("sends abs(szi) verbatim for a full close", () => {
    expect(getCloseOrderSize(0.05, "-0.05000", 5)).toBe("0.05000")
    expect(getCloseOrderSize(12.5, "12.5", 1)).toBe("12.5")
  })

  it("floors a partial close to szDecimals", () => {
    expect(getCloseOrderSize(0.0256789, "0.05", 5)).toBe("0.02567")
  })
})
