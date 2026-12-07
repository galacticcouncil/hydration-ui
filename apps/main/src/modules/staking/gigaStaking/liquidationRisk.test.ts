import Big from "big.js"
import { describe, expect, it } from "vitest"

import { getLiquidationRisk } from "./liquidationRisk"

// Account 16Zha82… at block 17,807,254 (2026-12-05 sell-off)
const healthFactor = Big("1.0805")
const oraclePrice = Big("0.0045531")
const liquidationPrice = oraclePrice.div(healthFactor)

describe("getLiquidationRisk", () => {
  it("shows the real buffer and where HF is heading when spot lags the EMA", () => {
    const risk = getLiquidationRisk({
      healthFactor,
      oraclePrice,
      spotPrice: Big("0.0042212"),
      liquidationPrice,
    })

    expect(risk.bufferPct).toBeCloseTo(7.45, 2)
    expect(risk.projectedHf?.toNumber()).toBeCloseTo(1.0017, 4)
    expect(risk.riskHf.toNumber()).toBeCloseTo(1.0017, 4)
    expect(risk.isMarketBelowOracle).toBe(true)
    expect(risk.isSpotBelowLiquidation).toBe(false)
  })

  it("flags spot below the liquidation price", () => {
    const risk = getLiquidationRisk({
      healthFactor,
      oraclePrice,
      spotPrice: Big("0.0041"),
      liquidationPrice,
    })

    expect(risk.isSpotBelowLiquidation).toBe(true)
    expect(risk.riskHf.lt(1)).toBe(true)
  })

  it("does not alarm in a rising market", () => {
    const risk = getLiquidationRisk({
      healthFactor,
      oraclePrice,
      spotPrice: Big("0.005"),
      liquidationPrice,
    })

    expect(risk.projectedHf?.gt(healthFactor)).toBe(true)
    expect(risk.riskHf.eq(healthFactor)).toBe(true)
    expect(risk.isMarketBelowOracle).toBe(false)
  })
})
