import { describe, expect, it } from "vitest"

import { normalizeAddressForPlatform } from "@/modules/trade/swap/sections/XcSwap/lib/addressValidatorForPlatform"

describe("normalizeAddressForPlatform", () => {
  it("lowercases an all-caps bech32 BTC address", () => {
    expect(
      normalizeAddressForPlatform(
        "btc",
        "BC1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KV8F3T4",
      ),
    ).toBe("bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4")
  })

  it("leaves a base58 BTC address, whose case matters", () => {
    const address = "1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2"
    expect(normalizeAddressForPlatform("btc", address)).toBe(address)
  })
})
