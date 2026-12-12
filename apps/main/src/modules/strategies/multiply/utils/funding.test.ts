import { describe, expect, it } from "vitest"

import { getMoneyMarketShortfall } from "@/modules/strategies/multiply/utils/funding"

describe("getMoneyMarketShortfall", () => {
  it("withdraws nothing while the wallet covers the amount", () => {
    expect(getMoneyMarketShortfall("10", "15")).toBe("0")
    expect(getMoneyMarketShortfall("15", "15")).toBe("0")
    expect(getMoneyMarketShortfall("", "15")).toBe("0")
  })

  it("withdraws only what the wallet lacks", () => {
    expect(getMoneyMarketShortfall("100", "15")).toBe("85")
    expect(getMoneyMarketShortfall("0.3", "0.1")).toBe("0.2")
    expect(getMoneyMarketShortfall("50", "")).toBe("50")
  })
})
