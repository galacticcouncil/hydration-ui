import { useMemo } from "react"
import { useTranslation } from "react-i18next"

import { isSimpleLoop } from "@/modules/strategies/multiply/config/pairs"
import { useLooper } from "@/modules/strategies/multiply/hooks/useLooperFactory"
import {
  type MultiplyPairRow,
  useLoopCandidates,
} from "@/modules/strategies/multiply/hooks/useMultiplyPairMetrics"
import type { MultiplyUnavailableReason } from "@/modules/strategies/multiply/utils/availability"
import {
  sortDebtLoops,
  summarizeCollaterals,
} from "@/modules/strategies/multiply/utils/loops"

type Row = MultiplyPairRow

// reasons that won't clear on their own: these loops aren't offered at all
const HIDDEN_REASONS = [
  "sameAsset",
  "isolated",
  "notCollateral",
  "notBorrowable",
  "reserveFrozen",
] as const

const isHidden = (
  reason: MultiplyUnavailableReason,
): reason is (typeof HIDDEN_REASONS)[number] =>
  (HIDDEN_REASONS as readonly string[]).includes(reason)

export type LoopOption = Row & {
  data: NonNullable<Row["data"]>
  collateralReserve: NonNullable<Row["collateralReserve"]>
  debtReserve: NonNullable<Row["debtReserve"]>
  collateralAssetId: string
  maxNetApy: number | null
  unavailable: boolean
  reason: string | null
}

export type CollateralOption = ReturnType<
  typeof summarizeCollaterals<LoopOption>
>[number]

/** A collateral's loops for the debt table, best first. */
export const getDebtOptions = <T extends LoopOption>(
  options: T[],
  collateralAssetId: string | null,
) =>
  sortDebtLoops(
    options.filter(
      (o) =>
        o.collateralAssetId === collateralAssetId &&
        o.pair.debtAssetId !== collateralAssetId,
    ),
  )

/**
 * Every loop of the market, one row per collateral and its debts; loops that
 * can't open are `unavailable` with a short status in `reason`. `options` and `collaterals`
 * are null while the reserves load.
 */
export const useLoopOptions = () => {
  const { t } = useTranslation("strategies")
  const rows = useLoopCandidates()
  const { mode } = useLooper()

  // hidden reserves never get here; loops blocked for good aren't offered
  const options = useMemo(
    () =>
      rows?.flatMap((row): LoopOption[] => {
        const { data, collateralReserve, debtReserve } = row
        if (!data || !collateralReserve || !debtReserve) return []
        const reason = data.unavailableReason
        if (reason && isHidden(reason)) return []
        if (
          mode === "simple" &&
          !isSimpleLoop(row.pair.collateralAssetId, row.pair.debtAssetId)
        )
          return []
        return [
          {
            ...row,
            data,
            collateralReserve,
            debtReserve,
            collateralAssetId: row.pair.collateralAssetId,
            maxNetApy: data.maxNetApy,
            unavailable: !!reason,
            // a short status for the picker's badge
            reason: reason && t(`multiply.unavailable.badge.${reason}`),
          },
        ]
      }) ?? null,
    [rows, mode, t],
  )
  const collaterals = useMemo(
    () => options && summarizeCollaterals(options),
    [options],
  )
  return { options, collaterals }
}
