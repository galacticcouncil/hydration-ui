import { formatUnits } from "viem"

import { WAD_DECIMALS } from "@/modules/strategies/looper/config/constants"
import { type TradeSide } from "@/modules/strategies/looper/config/pairs"
import { type PnlHistoryPoint } from "@/modules/strategies/looper/hooks/usePositionPnlHistory"
import { ORACLE_DECIMALS } from "@/modules/strategies/looper/utils/pnlHistory"

export type EntryState = Pick<
  PnlHistoryPoint,
  "nav" | "price" | "debtPrice"
> & {
  // WAD, without what a swap still in flight will buy
  leverage: bigint
}

export type EntryDeposit = {
  // collateral base units
  amount: bigint
  // the collateral's USD price at the deposit
  price: bigint
  // right before the deposit, null on the first one
  before: EntryState | null
  // once its ramp is done, or now while it still runs
  after: EntryState
}

export const toUsd = (price: bigint) =>
  Number(formatUnits(price, ORACLE_DECIMALS))

// both amounts in the collateral's base units, a scale the average divides out
export const toHolding = ({ nav, leverage, price, debtPrice }: EntryState) => {
  const equity = Number(nav)
  const size = equity * Number(formatUnits(leverage, WAD_DECIMALS))
  return { size, debt: ((size - equity) * toUsd(price)) / toUsd(debtPrice) }
}

/**
 * The average USD price of what the position trades: a long's collateral, a
 * short's debt. A deposit re-levers the whole position, so it weighs by what its
 * ramp bought or sold. Selling out of a position leaves its average as it was.
 */
export const getEntryPrice = (
  side: TradeSide,
  deposits: EntryDeposit[],
): number | null => {
  const average = deposits.reduce((average, deposit) => {
    const { before, after } = deposit
    const amount = Number(deposit.amount)
    const from = before ? toHolding(before) : { size: 0, debt: 0 }
    const to = toHolding(after)
    const [held, holds, traded] =
      side === "long"
        ? [
            from.size,
            to.size,
            amount * toUsd(deposit.price) +
              (to.debt - from.debt) * toUsd(after.debtPrice),
          ]
        : [
            from.debt,
            to.debt,
            (to.size - from.size - amount) * toUsd(after.price),
          ]
    return holds > 0 ? (average * held + traded) / holds : 0
  }, 0)
  return average > 0 ? average : null
}
