/** +1 for long, −1 for short. */
export type PerpsSide = 1 | -1

export const sideOf = (isLong: boolean): PerpsSide => (isLong ? 1 : -1)

type SidePair = readonly [string | number, string | number]

type MaxSizeForSideParams = {
  isLong: boolean
  /** `activeAssetData.maxTradeSzs`: [long, short]. */
  maxTradeSzs: SidePair
  /** `activeAssetData.availableToTrade`: [long, short], in USDC. */
  availableToTrade: SidePair
  leverage: number
  price: number
  /** Limit orders, and leverage that isn't saved yet, size from availableToTrade. */
  fromAvailable: boolean
}

export const maxSizeForSide = ({
  isLong,
  maxTradeSzs,
  availableToTrade,
  leverage,
  price,
  fromAvailable,
}: MaxSizeForSideParams): number => {
  const index = isLong ? 0 : 1
  if (!fromAvailable) return Number(maxTradeSzs[index]) || 0
  if (price <= 0) return 0
  return ((Number(availableToTrade[index]) || 0) * leverage) / price
}

export const isolatedLiquidationPrice = (
  entry: number,
  margin: number,
  size: number,
  side: PerpsSide,
  maxLeverage: number,
): number | null => {
  if (size <= 0 || maxLeverage <= 0) return null
  const l = 1 / (2 * maxLeverage)
  const price = (entry - (side * margin) / size) / (1 - side * l)
  return price > 0 ? price : null
}

export const marginRequired = (
  size: number,
  price: number,
  leverage: number,
): number => (leverage > 0 ? (size * price) / leverage : 0)

export const removableMargin = (
  marginUsed: number,
  positionValue: number,
  leverage: number,
): number =>
  Math.max(
    0,
    marginUsed - Math.max(positionValue / leverage, 0.1 * positionValue),
  )

/** Signed price change from entry (not return on equity). */
export const pctFromEntry = (price: number, entry: number): number =>
  entry > 0 ? (price - entry) / entry : 0

export const priceFromPct = (pct: number, entry: number): number =>
  entry * (1 + pct)

export const estPnl = (
  exit: number,
  entry: number,
  size: number,
  side: PerpsSide,
): number => (exit - entry) * size * side
