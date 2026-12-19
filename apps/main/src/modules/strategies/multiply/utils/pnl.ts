import { getToken } from "@galacticcouncil/ui/utils"

export type PnlUnit = "usd" | "percent"

/** PnL as a % of the cost basis; 0 while there is no cost basis. */
export const pnlPercent = (pnl: number, principal: number) =>
  principal > 0 ? (pnl / principal) * 100 : 0

/**
 * A directional trade's PnL in USD: net value now minus what the deposits were
 * worth when they were made, so the collateral's own price move counts.
 */
export const getDirectionalPnl = (navUsd: number, costUsd: number) => {
  const usd = navUsd - costUsd
  return { usd, percent: pnlPercent(usd, costUsd) }
}

/**
 * A USD or % PnL as it is shown: to 2 decimals, "+" on a gain. One that rounds
 * to zero is a plain 0, never "-$0.00"; adding 0 turns -0 into 0.
 */
export const toShownPnl = (pnl: number) => {
  const value = Number(pnl.toFixed(2)) + 0
  return { prefix: value > 0 ? "+" : "", value }
}

/** Green for a gain, red for a loss, the default colour when shown as zero. */
export const pnlColor = (pnl: number) => {
  const { value } = toShownPnl(pnl)
  return value > 0
    ? getToken("accents.success.emphasis")
    : value < 0
      ? getToken("accents.danger.emphasis")
      : undefined
}
