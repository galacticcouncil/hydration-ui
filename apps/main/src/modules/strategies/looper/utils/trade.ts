import { getToken } from "@galacticcouncil/ui/utils"
import Big from "big.js"

import {
  LOOPER_MIN_LEVERAGE,
  LOOPER_MIN_SHORT_LEVERAGE,
} from "@/modules/strategies/looper/config/constants"
import {
  findLoopGroup,
  getOpenDebts,
  LOOP_GROUPS,
  type TradeSide,
} from "@/modules/strategies/looper/config/pairs"

type AssetPair = { collateralAssetId: string; debtAssetId: string }

export const getTradeSide = ({
  collateralAssetId,
  debtAssetId,
}: AssetPair): TradeSide | null =>
  findLoopGroup(collateralAssetId, debtAssetId)?.name ?? null

export const getTradeGroup = (side: TradeSide) =>
  LOOP_GROUPS.find((g) => g.name === side)!

export const getTradeAssets = (side: TradeSide, pair: AssetPair) =>
  side === "long"
    ? { assetId: pair.collateralAssetId, againstId: pair.debtAssetId }
    : { assetId: pair.debtAssetId, againstId: pair.collateralAssetId }

export const resolveTradePair = (
  side: TradeSide,
  requested: { collateral?: string; debt?: string },
): AssetPair => {
  const group = getTradeGroup(side)
  const pick = (ids: string[], id?: string) =>
    id && ids.includes(id) ? id : ids[0]!

  return {
    collateralAssetId: pick(group.collaterals, requested.collateral),
    debtAssetId: pick(getOpenDebts(group), requested.debt),
  }
}

export const switchTradeSide = (
  from: TradeSide,
  to: TradeSide,
  pair: AssetPair,
) => {
  const { assetId } = getTradeAssets(from, pair)
  return resolveTradePair(
    to,
    to === "long" ? { collateral: assetId } : { debt: assetId },
  )
}

// A loop's leverage is collateral / deposit. A short's exposure is its debt, so
// its leverage, as on perps, is debt / deposit: one less.
const SHORT_LEVERAGE_OFFSET = 1

export const getShownLeverage = (pair: AssetPair, leverage: number) =>
  getTradeSide(pair) === "short" ? leverage - SHORT_LEVERAGE_OFFSET : leverage

/** In the contract's loop leverage. */
export const getMinLeverage = (pair: AssetPair) =>
  getTradeSide(pair) === "short"
    ? LOOPER_MIN_SHORT_LEVERAGE
    : LOOPER_MIN_LEVERAGE

type ShortPrices = {
  /** the contract's loop leverage */
  leverage: number
  assetPriceUsd: number
  againstPriceUsd: number
}

const toDecimals = (value: Big, decimals: number) =>
  value.round(decimals, Big.roundHalfUp).toFixed()

export const getShortDeposit = (
  size: string,
  { leverage, assetPriceUsd, againstPriceUsd }: ShortPrices,
  decimals: number,
) =>
  Number(size) > 0 &&
  assetPriceUsd > 0 &&
  againstPriceUsd > 0 &&
  leverage > SHORT_LEVERAGE_OFFSET
    ? toDecimals(
        Big(size)
          .times(assetPriceUsd)
          .div(againstPriceUsd)
          .div(leverage - SHORT_LEVERAGE_OFFSET),
        decimals,
      )
    : ""

export const getShortSize = (
  deposit: string,
  { leverage, assetPriceUsd, againstPriceUsd }: ShortPrices,
  decimals: number,
) =>
  Number(deposit) > 0 && assetPriceUsd > 0 && againstPriceUsd > 0
    ? toDecimals(
        Big(deposit)
          .times(againstPriceUsd)
          .times(leverage - SHORT_LEVERAGE_OFFSET)
          .div(assetPriceUsd),
        decimals,
      )
    : ""

/** From the health factor at the given price. */
export const getLiquidationPrice = (
  side: TradeSide,
  priceUsd: number,
  healthFactor: number,
) => (side === "long" ? priceUsd / healthFactor : priceUsd * healthFactor)

/** In percent. */
export const getPriceChange = (from: number, to: number) =>
  (to / from - 1) * 100

type LiquidationAlert = "warning" | "danger"

/** `change` is in percent. */
export const getLiquidationAlert = (
  change: number,
  healthFactor: number,
): LiquidationAlert | null => {
  // past liquidation the distance grows again
  const distance = healthFactor < 1 ? 0 : Math.abs(change)
  if (distance < 5) return "danger"
  return distance < 10 ? "warning" : null
}

export const liquidationAlertColor = (alert: LiquidationAlert) =>
  getToken(
    alert === "danger"
      ? "accents.danger.secondary"
      : "accents.alertAlt.primary",
  )
