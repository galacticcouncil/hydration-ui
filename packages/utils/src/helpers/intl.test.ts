import { describe, expect, it } from "vitest"

import { formatCurrency, formatNumber } from "./intl"

describe("maximumFractionDigits: 0", () => {
  it("rounds numbers to whole", () => {
    // Thousands are grouped with a space.
    expect(formatNumber(55363.06, "en", { maximumFractionDigits: 0 })).toMatch(
      /^55\s363$/,
    )
  })

  it("rounds currency to whole", () => {
    expect(formatCurrency(10.5, "en", { maximumFractionDigits: 0 })).toBe("$11")
  })
})
