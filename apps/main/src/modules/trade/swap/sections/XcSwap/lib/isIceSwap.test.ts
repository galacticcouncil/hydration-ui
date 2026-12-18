import { Trade, TradeType } from "@galacticcouncil/sdk-next/sor"
import { describe, expect, it, vi } from "vitest"

import {
  AssetLookup,
  isIceSwap,
} from "@/modules/trade/swap/sections/XcSwap/lib/isIceSwap"

vi.mock("@/providers/assetsProvider", () => ({}))

const trade = (amountIn: bigint, amountOut: bigint, type = TradeType.Sell) =>
  ({
    type,
    amountIn,
    amountOut,
    swaps: [
      { assetIn: 1, assetOut: 2 },
      { assetIn: 2, assetOut: 3 },
    ],
  }) as Trade

const lookup = (aTokens: Record<string, string> = {}) =>
  ({
    getAsset: () => ({ existentialDeposit: "100" }),
    getErc20AToken: (id: string) =>
      aTokens[id] ? { underlyingAssetId: aTokens[id] } : undefined,
  }) as unknown as AssetLookup

describe("isIceSwap", () => {
  it("takes an open route", () => {
    expect(isIceSwap(trade(1000n, 1000n), 1, true, lookup())).toBe(true)
  })

  it("leaves a closed or empty route to the Router", () => {
    const empty = { ...trade(1000n, 1000n), swaps: [] } as unknown as Trade

    expect(isIceSwap(trade(1000n, 1000n), 1, false, lookup())).toBe(false)
    expect(isIceSwap(empty, 1, true, lookup())).toBe(false)
  })

  it("leaves an aToken and its underlying to the Router, both ways", () => {
    const swap = trade(1000n, 1000n)

    expect(isIceSwap(swap, 1, true, lookup({ "1": "3" }))).toBe(false)
    expect(isIceSwap(swap, 1, true, lookup({ "3": "1" }))).toBe(false)
  })

  it("compares the signed amounts, not the quote, with the ED", () => {
    // A sell signs the output less the slippage: 100 -> 99
    expect(isIceSwap(trade(1000n, 100n), 1, true, lookup())).toBe(false)
    // A buy signs the exact output and the input plus the slippage: 99 -> 100
    expect(isIceSwap(trade(99n, 100n, TradeType.Buy), 1, true, lookup())).toBe(
      true,
    )
    expect(isIceSwap(trade(99n, 1000n), 1, true, lookup())).toBe(false)
  })
})
