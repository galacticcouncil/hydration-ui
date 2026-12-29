import { describe, expect, it } from "vitest"

import {
  getDeployHealthFactor,
  projectLooperPosition,
} from "@/modules/strategies/looper/utils/projection"
import {
  getLiquidationAlert,
  getLiquidationPrice,
  getPriceChange,
  getShortDeposit,
  getShortSize,
  getShownLeverage,
  getTradeSide,
  resolveTradePair,
  switchTradeSide,
} from "@/modules/strategies/looper/utils/trade"

const TBTC = "1000765"
const ETH = "34"
const WSTETH = "1000809"
const USDT = "23"
const EURC = "44"
const HOLLAR = "222"

const pair = (collateralAssetId: string, debtAssetId: string) => ({
  collateralAssetId,
  debtAssetId,
})

describe("resolveTradePair", () => {
  it("starts on tBTC, long against HOLLAR and short against USDT", () => {
    expect(resolveTradePair("long", {})).toEqual(pair(TBTC, HOLLAR))
    expect(resolveTradePair("short", {})).toEqual(pair(USDT, TBTC))
  })

  it("keeps what the side offers and replaces the rest", () => {
    expect(resolveTradePair("short", { collateral: EURC, debt: ETH })).toEqual(
      pair(EURC, ETH),
    )
    expect(resolveTradePair("long", { collateral: ETH, debt: USDT })).toEqual(
      pair(ETH, HOLLAR),
    )
    // HOLLAR can't be supplied
    expect(resolveTradePair("short", { collateral: HOLLAR })).toEqual(
      pair(USDT, TBTC),
    )
  })
})

describe("switchTradeSide", () => {
  it("carries the traded asset over, or falls back to tBTC", () => {
    expect(switchTradeSide("long", "short", pair(ETH, HOLLAR))).toEqual(
      pair(USDT, ETH),
    )
    expect(switchTradeSide("short", "long", pair(EURC, ETH))).toEqual(
      pair(ETH, HOLLAR),
    )
    expect(switchTradeSide("long", "short", pair(WSTETH, HOLLAR))).toEqual(
      pair(USDT, TBTC),
    )
  })
})

describe("getShownLeverage", () => {
  it("is one less on a short only", () => {
    expect(getTradeSide(pair(USDT, TBTC))).toBe("short")
    expect(getShownLeverage(pair(USDT, TBTC), 3)).toBe(2)
    expect(getShownLeverage(pair(TBTC, USDT), 3)).toBe(3)
    expect(getShownLeverage(pair("15", "5"), 3)).toBe(3)
  })
})

describe("short amounts", () => {
  const prices = { leverage: 3, assetPriceUsd: 80_000, againstPriceUsd: 1 }

  it("deposits half of a 2× short, and back", () => {
    expect(getShortDeposit("1", prices, 6)).toBe("40000")
    expect(getShortSize("40000", prices, 8)).toBe("1")
  })

  it("opens the typed size", () => {
    const deposit = getShortDeposit("0.0137", prices, 6)
    expect(
      projectLooperPosition({
        amount: Number(deposit),
        collateralPriceUsd: 1,
        debtPriceUsd: 80_000,
        leverage: 3,
        lt: 0.9,
        minHf: 1.1,
        supplyApy: 0,
        borrowApy: 0,
      }).debt,
    ).toBeCloseTo(0.0137, 8)
  })

  it("is empty without an amount or a price", () => {
    expect(getShortDeposit("", prices, 6)).toBe("")
    expect(getShortDeposit("0", prices, 6)).toBe("")
    expect(getShortDeposit("1", { ...prices, assetPriceUsd: 0 }, 6)).toBe("")
    expect(getShortSize("1", { ...prices, assetPriceUsd: 0 }, 8)).toBe("")
  })

  it("never writes an exponent", () => {
    expect(getShortSize("0.001", prices, 8)).toBe("0.00000003")
  })
})

describe("getLiquidationPrice", () => {
  it("is where the health factor reaches 1", () => {
    const entry = 72_800
    const long = getLiquidationPrice(
      "long",
      entry,
      getDeployHealthFactor(0.85, 1.1, 3),
    )
    // 3 supplied, debt worth 2 at entry
    expect((3 * long * 0.85) / (2 * entry)).toBeCloseTo(1)

    const short = getLiquidationPrice(
      "short",
      entry,
      getDeployHealthFactor(0.9, 1.1, 3),
    )
    // 3 supplied in stables, 2 worth of the asset owed
    expect((3 * entry * 0.9) / (2 * short)).toBeCloseTo(1)
  })
})

describe("getPriceChange", () => {
  it("falls to a long's liquidation and rises to a short's", () => {
    const toLiquidation = (side: "long" | "short") =>
      getPriceChange(100, getLiquidationPrice(side, 100, 1.25))
    expect(toLiquidation("long")).toBeCloseTo(-20)
    expect(toLiquidation("short")).toBeCloseTo(25)
  })
})

describe("getLiquidationAlert", () => {
  it("warns under 10% and turns to danger under 5%, whichever way the price goes", () => {
    for (const sign of [-1, 1]) {
      expect(getLiquidationAlert(sign * 10, 1.1)).toBe(null)
      expect(getLiquidationAlert(sign * 9.99, 1.1)).toBe("warning")
      expect(getLiquidationAlert(sign * 5, 1.05)).toBe("warning")
      expect(getLiquidationAlert(sign * 4.99, 1.05)).toBe("danger")
    }
  })

  it("stays in danger past liquidation", () => {
    expect(getLiquidationAlert(25, 0.8)).toBe("danger")
  })
})
