import { describe, expect, it } from "vitest"

import { getYouReceive } from "@/modules/trade/swap/sections/XcTwap/utils/payout"

describe("getYouReceive", () => {
  it("subtracts the payout fees", () => {
    expect(getYouReceive(1_000n, 4, 20n)).toBe(920n)
  })

  it("is the full amount with no payout fee (NEAR)", () => {
    expect(getYouReceive(1_000n, 10, 0n)).toBe(1_000n)
  })

  it("never goes below 0", () => {
    expect(getYouReceive(50n, 4, 20n)).toBe(0n)
  })
})
