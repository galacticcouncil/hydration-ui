import { getToken } from "@galacticcouncil/ui/utils"

import { type PnlAmount } from "@/modules/strategies/looper/utils/positions"

export type PnlUnit = "usd" | "percent"

export const pnlPercent = (pnl: number, principal: number) =>
  principal > 0 ? (pnl / principal) * 100 : 0

export const getDirectionalPnl = (navUsd: number, costUsd: number) => {
  const usd = navUsd - costUsd
  return { usd, percent: pnlPercent(usd, costUsd) }
}

/** Adding 0 turns -0 into 0, which would format as "-$0.00". */
export const toShownPnl = (pnl: number) => {
  const value = Number(pnl.toFixed(2)) + 0
  return { prefix: value > 0 ? "+" : "", value }
}

export const flattenDustPnl = <
  T extends { usd: number | null; percent: number },
>(
  pnl: T,
): T =>
  pnl.usd !== null && toShownPnl(pnl.usd).value === 0
    ? { ...pnl, percent: 0 }
    : pnl

const signColor = (shown: number) =>
  shown > 0
    ? getToken("accents.success.emphasis")
    : shown < 0
      ? getToken("accents.danger.emphasis")
      : undefined

export const pnlColor = (pnl: number) => signColor(toShownPnl(pnl).value)

/**
 * USD to the cent. An asset amount in full, for the formatter to round by its
 * size, unless its USD value shows as $0.00: cents would flatten 0.004 tBTC.
 */
export const toShownPnlAmount = (pnl: PnlAmount) => {
  if (pnl.unit === "usd") return toShownPnl(pnl.usd ?? 0)
  if (pnl.usd !== null && toShownPnl(pnl.usd).value === 0)
    return { prefix: "", value: 0 }
  return { prefix: pnl.amount > 0 ? "+" : "", value: pnl.amount + 0 }
}

export const pnlAmountColor = (pnl: PnlAmount) =>
  signColor(toShownPnlAmount(pnl).value)
