import { getToken } from "@galacticcouncil/ui/utils"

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

export const pnlColor = (pnl: number) => {
  const { value } = toShownPnl(pnl)
  return value > 0
    ? getToken("accents.success.emphasis")
    : value < 0
      ? getToken("accents.danger.emphasis")
      : undefined
}
