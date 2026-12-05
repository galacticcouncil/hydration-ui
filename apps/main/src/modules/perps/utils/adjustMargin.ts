import {
  isolatedLiquidationPrice,
  sideOf,
} from "@/modules/perps/utils/formulas"

export type MarginDirection = "add" | "remove"

export type AdjustMarginCta = "enterAmount" | "exceedsAvailable" | "review"

/** The first state that applies wins. */
export const getAdjustMarginCta = (
  amount: number,
  available: number,
): AdjustMarginCta => {
  if (!(amount > 0)) return "enterAmount"
  if (amount > available) return "exceedsAvailable"
  return "review"
}

/** USDC moved into the position: negative when removing. */
export const marginDelta = (direction: MarginDirection, amount: number) =>
  direction === "add" ? amount : -amount

type LiquidationPriceParams = {
  isLong: boolean
  /** Absolute, in the coin. */
  size: number
  entryPx: number
  /** `marginUsed`, which on an isolated position includes the unrealized PnL. */
  margin: number
  pnl: number
  maxLeverage: number
  /** Hyperliquid's current price; null when it reports none. */
  liquidationPx: number | null
  /** USDC added to (positive) or removed from (negative) the margin. */
  delta: number
}

/**
 * The isolated liquidation price (§1.4) after moving `delta` in or out. §1.4
 * is linear in margin, so Hyperliquid's own price is shifted by `delta`'s
 * effect, keeping "before" exact. Without one, it prices from entry with the
 * margin net of unrealized PnL, which is what matches Hyperliquid's.
 */
export const adjustedLiquidationPrice = ({
  isLong,
  size,
  entryPx,
  margin,
  pnl,
  maxLeverage,
  liquidationPx,
  delta,
}: LiquidationPriceParams): number | null => {
  const side = sideOf(isLong)

  if (liquidationPx === null) {
    return isolatedLiquidationPrice(
      entryPx,
      margin - pnl + delta,
      size,
      side,
      maxLeverage,
    )
  }

  if (size <= 0 || maxLeverage <= 0) return null
  const l = 1 / (2 * maxLeverage)
  const price = liquidationPx - (side * delta) / size / (1 - side * l)
  return price > 0 ? price : null
}
