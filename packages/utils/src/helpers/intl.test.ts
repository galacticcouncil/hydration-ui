import { describe, expect, it } from "vitest"

import { getMaxSignificantDigits } from "./intl"

describe("getMaxSignificantDigits", () => {
  it("rounds a negative amount as it does the positive one", () => {
    for (const value of [0.5, 27.4051, 173.87, 12_345.67, 123_456.7])
      expect(getMaxSignificantDigits(-value, {})).toBe(
        getMaxSignificantDigits(value, {}),
      )
    expect(getMaxSignificantDigits(-12_345.67, {})).toBe(7)
  })
})
