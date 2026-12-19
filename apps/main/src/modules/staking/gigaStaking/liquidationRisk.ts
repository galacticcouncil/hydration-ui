import Big from "big.js"

/** Spot this far below the oracle (in %) is worth warning about. */
const MARKET_GAP_WARNING_PCT = 1

/**
 * Liquidation risk of a GIGAHDX position. Liquidation follows the oracle
 * (HDX/USDT 24h EMA), not spot, so spot only tells where HF is heading.
 * ponytail: spot is HDX/HOLLAR (HOLLAR ≈ $0.996), ~0.4% off a USD spot; switch
 * to the HDX/USDT LastBlock oracle if that ever matters.
 */
export const getLiquidationRisk = ({
  healthFactor,
  oraclePrice,
  spotPrice,
  liquidationPrice,
}: {
  healthFactor: Big
  oraclePrice: Big
  spotPrice: Big | null
  liquidationPrice: Big
}) => {
  const bufferPct = Big(1).minus(Big(1).div(healthFactor)).times(100).toNumber()

  if (!spotPrice || spotPrice.lte(0) || oraclePrice.lte(0)) {
    return {
      bufferPct,
      projectedHf: null,
      riskHf: healthFactor,
      marketGapPct: 0,
      isSpotBelowLiquidation: false,
      isMarketBelowOracle: false,
    }
  }

  const projectedHf = healthFactor.times(spotPrice).div(oraclePrice)
  const marketGapPct = Big(1)
    .minus(spotPrice.div(oraclePrice))
    .times(100)
    .toNumber()

  return {
    bufferPct,
    projectedHf,
    riskHf: projectedHf.lt(healthFactor) ? projectedHf : healthFactor,
    marketGapPct,
    isSpotBelowLiquidation: spotPrice.lte(liquidationPrice),
    isMarketBelowOracle: marketGapPct > MARKET_GAP_WARNING_PCT,
  }
}
