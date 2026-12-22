import { sumBy, values } from "remeda"

import { toShownPnl } from "@/modules/strategies/looper/utils/pnl"

/** What a total adds up, in the order it is listed. */
export const TOTAL_PARTS = ["pnl", "realized", "rewards"] as const
export type TotalPart = (typeof TOTAL_PARTS)[number]

/** `usd` is null while it loads and when it couldn't be read. */
export type PnlSum = {
  usd: number | null
  isApprox: boolean
  isLoading: boolean
}

export type TotalPnl = PnlSum & { parts: Record<TotalPart, PnlSum> }

/** In whole cents, so that the figures shown add up to the total shown. */
export const toPnlSum = (
  usd: number | null,
  { isApprox = false, isLoading = false } = {},
): PnlSum => ({
  usd: usd === null ? null : toShownPnl(usd).value,
  isApprox,
  isLoading: usd === null && isLoading,
})

/** One missing figure makes the sum missing: leaving it out could hide most of it. */
export const sumPnl = (sums: PnlSum[]): PnlSum => {
  const known = sums.flatMap(({ usd }) => (usd === null ? [] : [usd]))
  return toPnlSum(
    known.length === sums.length ? sumBy(known, (usd) => usd) : null,
    {
      isApprox: sums.some(({ isApprox }) => isApprox),
      isLoading: sums.some(({ isLoading }) => isLoading),
    },
  )
}

export const toTotalPnl = (parts: TotalPnl["parts"]): TotalPnl => ({
  ...sumPnl(values(parts)),
  parts,
})

export const toUnknownTotal = (state: { isLoading: boolean }): TotalPnl =>
  toTotalPnl({
    pnl: toPnlSum(null, state),
    realized: toPnlSum(null, state),
    rewards: toPnlSum(null, state),
  })

/** Each part adds up the same part of every total, so the sum is that of the totals too. */
export const sumTotals = (totals: TotalPnl[]): TotalPnl =>
  toTotalPnl({
    pnl: sumPnl(totals.map(({ parts }) => parts.pnl)),
    realized: sumPnl(totals.map(({ parts }) => parts.realized)),
    rewards: sumPnl(totals.map(({ parts }) => parts.rewards)),
  })
