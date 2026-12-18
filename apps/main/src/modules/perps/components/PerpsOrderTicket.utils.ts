export type SizeUnit = "base" | "quote"

/** A decimal price as typed: digits with at most one dot, or empty. */
export const PRICE_INPUT_PATTERN = /^(?:\d+\.?\d*|\.\d+)?$/

/** USDC amounts in the size input carry cents. */
const QUOTE_DECIMALS = 2

/**
 * Floors, never rounds: rounding a 100% size up puts the order over what the
 * account can afford and Hyperliquid rejects it outright.
 */
export const floorTo = (value: number, decimals: number): number => {
  if (!Number.isFinite(value) || value <= 0) return 0
  const factor = 10 ** decimals
  return Math.floor(value * factor + 1e-9) / factor
}

const toInput = (value: number, decimals: number): string => {
  const floored = floorTo(value, decimals)
  if (floored <= 0) return ""
  const fixed = floored.toFixed(decimals)
  return fixed.includes(".") ? fixed.replace(/\.?0+$/, "") : fixed
}

/** The typed size, in base units, whatever the input is denominated in. */
export const toBaseSize = (
  size: string,
  unit: SizeUnit,
  price: number,
): number => {
  const value = Number(size) || 0
  if (unit === "base") return value
  return price > 0 ? value / price : 0
}

/** A base size as the input shows it in `unit`, floored to its decimals. */
export const formatSizeInput = (
  baseSize: number,
  unit: SizeUnit,
  price: number,
  szDecimals: number,
): string => {
  const base = floorTo(baseSize, szDecimals)
  return unit === "base"
    ? toInput(base, szDecimals)
    : toInput(base * price, QUOTE_DECIMALS)
}

/** Slider / % box → input value: `percent` of `maxSize`, floored to szDecimals. */
export const sizeFromPercent = (
  percent: number,
  maxSize: number,
  unit: SizeUnit,
  price: number,
  szDecimals: number,
): string => formatSizeInput((maxSize * percent) / 100, unit, price, szDecimals)

/** Typed size → slider position, a whole percent of `maxSize` within 0–100. */
export const percentFromSize = (baseSize: number, maxSize: number): number => {
  if (maxSize <= 0 || baseSize <= 0) return 0
  return Math.min(100, Math.round((baseSize / maxSize) * 100))
}

type SpotMaxSizeInput = {
  isBuy: boolean
  isMarket: boolean
  /** Spendable balances: total less what open orders hold. */
  baseBalance: number
  quoteBalance: number
  /** The mark for a market order, the limit price for a limit order. */
  price: number
  /** Percent above the mark a market buy may fill at. */
  slippagePct: number
}

/**
 * The largest spot order, in base units. A sell spends the base asset. A buy
 * spends the quote asset, and a market buy is held at its slippage-adjusted
 * limit price, so 100% of the balance at the mark would be rejected.
 */
export const spotMaxSize = ({
  isBuy,
  isMarket,
  baseBalance,
  quoteBalance,
  price,
  slippagePct,
}: SpotMaxSizeInput): number => {
  if (!isBuy) return Math.max(0, baseBalance)
  const holdPrice = isMarket ? price * (1 + slippagePct / 100) : price
  return holdPrice > 0 ? Math.max(0, quoteBalance) / holdPrice : 0
}
