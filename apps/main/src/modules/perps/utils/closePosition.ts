import { MIN_ORDER_NOTIONAL_USD } from "@galacticcouncil/hyperliquid/config"

import { floorTo } from "@/modules/perps/components/PerpsOrderTicket.utils"

export const CLOSE_PERCENTS = [25, 50, 75, 100] as const

export type ClosePercent = (typeof CLOSE_PERCENTS)[number]

export type CloseCta =
  | "enterSize"
  | "exceedsPosition"
  | "enterPrice"
  | "minimum"
  | "review"

/** Sizes within this of the position count as all of it. */
const EPSILON = 1e-12

/** A close of the whole position, `positionSize` being `abs(szi)`. */
export const isFullClose = (size: number, positionSize: number) =>
  positionSize > 0 && size >= positionSize - EPSILON

type CloseCtaInput = {
  /** Base units, floored to szDecimals. */
  size: number
  positionSize: number
  /** What the close is valued at: the mark, or the limit price. */
  price: number
  isLimit: boolean
  limitPrice: number
}

/**
 * A full close is always offered, however small: the $10 minimum only stops a
 * partial close, and Hyperliquid's own answer is shown if it rejects a full one.
 */
export const getCloseCta = ({
  size,
  positionSize,
  price,
  isLimit,
  limitPrice,
}: CloseCtaInput): CloseCta => {
  if (size <= 0) return "enterSize"
  if (size > positionSize + EPSILON) return "exceedsPosition"
  if (isLimit && limitPrice <= 0) return "enterPrice"
  if (!isFullClose(size, positionSize) && size * price < MIN_ORDER_NOTIONAL_USD)
    return "minimum"
  return "review"
}

/**
 * The size sent with a close. A full close sends `abs(szi)` exactly as
 * Hyperliquid reported it, so no flooring or float noise can leave dust behind.
 */
export const getCloseOrderSize = (
  size: number,
  positionSzi: string,
  szDecimals: number,
): string => {
  const positionSize = Math.abs(Number(positionSzi))
  if (isFullClose(size, positionSize)) return positionSzi.replace(/^-/, "")
  return floorTo(size, szDecimals).toFixed(szDecimals)
}
