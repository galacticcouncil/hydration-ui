import { describe, expect, it, vi } from "vitest"

import {
  MIN_TRADE_SLIPPAGE,
  tradeLimitSchema,
  useTradeSettings,
} from "@/states/tradeSettings"

vi.mock("@/api/balances", () => ({}))
vi.mock("@/modules/trade/swap/components/TradeChart/TradeChart.utils", () => ({
  TRADE_CHART_TYPES: ["candles"],
}))

describe("swap slippage minimum", () => {
  it("rejects a trade limit the SDK would throw on", () => {
    expect(tradeLimitSchema.safeParse({ slippage: 0 }).success).toBe(false)
    expect(
      tradeLimitSchema.safeParse({ slippage: MIN_TRADE_SLIPPAGE }).success,
    ).toBe(true)
  })

  it("repairs a slippage of 0 saved by version 4", async () => {
    const state = useTradeSettings.getInitialState()
    const saved = {
      ...state,
      swap: { ...state.swap, single: { swapSlippage: 0 } },
    }

    const migrated = await useTradeSettings.persist
      .getOptions()
      .migrate?.(saved, 4)

    expect(migrated).toMatchObject({
      swap: { single: { swapSlippage: MIN_TRADE_SLIPPAGE } },
    })
  })
})
