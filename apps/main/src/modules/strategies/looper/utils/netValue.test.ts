import { describe, expect, it } from "vitest"

import { getLooperNetValueUsd } from "@/modules/strategies/looper/utils/netValue"

const VDOT = { nav: 100n * 10n ** 10n, decimals: 10, priceUsd: 10 }
const ETH = { nav: 5n * 10n ** 17n, decimals: 18, priceUsd: 3000 }

describe("getLooperNetValueUsd", () => {
  it("sums positions at their own decimals and price", () => {
    expect(getLooperNetValueUsd([VDOT, ETH])).toBe(1000 + 1500)
  })

  it("is zero without positions", () => {
    expect(getLooperNetValueUsd([])).toBe(0)
  })

  it("is null, not a partial sum, when a price is missing", () => {
    for (const priceUsd of [undefined, 0]) {
      expect(getLooperNetValueUsd([VDOT, { ...ETH, priceUsd }])).toBeNull()
    }
  })
})
