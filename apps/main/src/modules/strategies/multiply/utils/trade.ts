import Big from "big.js"

import {
  findLoopGroup,
  getOpenDebts,
  LOOP_GROUPS,
  type TradeSide,
} from "@/modules/strategies/multiply/config/pairs"

type AssetPair = { collateralAssetId: string; debtAssetId: string }

/** The side a pair trades, or null when it is a yield or custom loop. */
export const getTradeSide = ({
  collateralAssetId,
  debtAssetId,
}: AssetPair): TradeSide | null =>
  findLoopGroup(collateralAssetId, debtAssetId)?.name ?? null

export const getTradeGroup = (side: TradeSide) =>
  LOOP_GROUPS.find((g) => g.name === side)!

/** The traded asset and the stablecoin it is traded against. */
export const getTradeAssets = (side: TradeSide, pair: AssetPair) =>
  side === "long"
    ? { assetId: pair.collateralAssetId, againstId: pair.debtAssetId }
    : { assetId: pair.debtAssetId, againstId: pair.collateralAssetId }

/** The requested pair, each leg the side doesn't offer replaced by its first. */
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

/** The other side's pair on the same traded asset, where it offers it. */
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

/** The leverage to show for a pair at the contract's loop leverage. */
export const getShownLeverage = (pair: AssetPair, leverage: number) =>
  getTradeSide(pair) === "short" ? leverage - SHORT_LEVERAGE_OFFSET : leverage

type ShortPrices = {
  /** the contract's loop leverage */
  leverage: number
  assetPriceUsd: number
  againstPriceUsd: number
}

const toDecimals = (value: Big, decimals: number) =>
  value.round(decimals, Big.roundHalfUp).toFixed()

/** The deposit a short of `size` takes, "" without an amount or prices. */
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

/** The short a deposit opens, "" without an amount or prices. */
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

/**
 * The traded asset's USD price at which the position is liquidated, with the
 * stablecoin's price held: a long's collateral falls, a short's debt rises.
 */
export const getLiquidationPrice = (
  side: TradeSide,
  entryPriceUsd: number,
  healthFactor: number,
) =>
  side === "long" ? entryPriceUsd / healthFactor : entryPriceUsd * healthFactor
