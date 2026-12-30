import Big from "big.js"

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

type LiquidationAfterOrderParams = {
  /** What is already open in the order's market. */
  position?: {
    /** Signed: positive when long. */
    szi: string
    positionValue: string
    /** On isolated margin this includes the unrealized PnL. */
    marginUsed: string
    liquidationPx: string | null
    /** The limit Hyperliquid applies to it, which can be under the market's. */
    maxLeverage: number
  }
  side: PerpsSide
  size: number
  price: number
  leverage: number
  maxLeverage: number
  /** The account behind a cross position; null on isolated margin. */
  cross: { accountValue: number; maintenanceMargin: number } | null
}

/**
 * The liquidation price once the order has filled. A market holds one position,
 * so the order adds to what is open there, reduces it, or closes and flips it.
 * Null when nothing is left open, or nothing can liquidate it.
 */
export const liquidationPriceAfterOrder = ({
  position,
  side,
  size,
  price,
  leverage,
  maxLeverage: marketMaxLeverage,
  cross,
}: LiquidationAfterOrderParams): number | null => {
  const held = Number(position?.szi ?? 0)
  const heldValue = Number(position?.positionValue ?? 0)
  const net = Big(held)
    .plus(side * size)
    .toNumber()
  if (net === 0) return null

  const maxLeverage = position?.maxLeverage ?? marketMaxLeverage
  const netSize = Math.abs(net)
  const netSide = sideOf(net > 0)
  // The open part counts at the mark, which the account's figures are taken at.
  const netPrice = (Math.sign(held) * heldValue + side * size * price) / net

  if (cross) {
    // The maintenance margin already covers the open part; the formula adds the
    // net position's own.
    const others =
      cross.maintenanceMargin -
      (maxLeverage > 0 ? heldValue / (2 * maxLeverage) : 0)
    const margin = cross.accountValue - others
    if (margin <= 0) return null
    return isolatedLiquidationPrice(
      netPrice,
      margin,
      netSize,
      netSide,
      maxLeverage,
    )
  }

  if (position && held * side < 0) {
    // Margin leaves in proportion to what is closed, so the price stays put.
    if (held * net > 0) return Number(position.liquidationPx) || null
    // Flipped: only the part past the close is open, on margin of its own.
    return isolatedLiquidationPrice(
      price,
      marginRequired(netSize, price, leverage),
      netSize,
      netSide,
      maxLeverage,
    )
  }

  return isolatedLiquidationPrice(
    netPrice,
    Number(position?.marginUsed ?? 0) + marginRequired(size, price, leverage),
    netSize,
    netSide,
    maxLeverage,
  )
}

type SpotHolding = {
  total: string
  hold: string
  /** Only on portfolio margin. */
  spotHold?: string
}

/**
 * The part of a spot balance that is tied up. On portfolio margin `hold` goes
 * negative by what could still be borrowed, and `spotHold` is what is really
 * held: borrowing room is not the user's money.
 */
export const heldSpotBalance = ({
  hold,
  spotHold = "0",
}: Omit<SpotHolding, "total">): string =>
  [hold, spotHold]
    .reduce((max, value) => (max.gt(value) ? max : Big(value)), Big(0))
    .toString()

/** The part of a spot balance the account owns and can move. */
export const freeSpotBalance = (balance: SpotHolding): string => {
  const free = Big(balance.total).minus(heldSpotBalance(balance))

  return free.gt(0) ? free.toString() : "0"
}

/** Share kept back of the free balance or the positions' value, the lesser. */
const POSITIONS_BUFFER = 0.01

/**
 * The free balance less a buffer: cross positions move it with the mark price,
 * so sending all of it can be refused.
 */
export const keepPositionsBuffer = (
  free: string,
  crossPositionsValue: string,
): string => {
  const base = Big(free).lt(crossPositionsValue) ? free : crossPositionsValue
  // Derived from two streams, so the value can dip below zero between updates.
  if (Big(base).lte(0)) return free

  return Big(free).minus(Big(base).times(POSITIONS_BUFFER)).toString()
}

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
