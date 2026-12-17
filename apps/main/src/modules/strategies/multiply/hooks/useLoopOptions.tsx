import {
  createContext,
  type PropsWithChildren,
  useContext,
  useMemo,
} from "react"
import { useTranslation } from "react-i18next"

import {
  isLoopEnabled,
  isYieldLoopEnabled,
} from "@/modules/strategies/multiply/config/pairs"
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

const useLoopOptionsValue = () => {
  const { t } = useTranslation("strategies")
  const rows = useLoopCandidates()

  // hidden reserves never get here; loops blocked for good aren't offered
  const options = useMemo(
    () =>
      rows?.flatMap((row): LoopOption[] => {
        const { data, collateralReserve, debtReserve } = row
        if (!data || !collateralReserve || !debtReserve) return []
        const reason = data.unavailableReason
        if (reason && isHidden(reason)) return []
        if (!isLoopEnabled(row.pair.collateralAssetId, row.pair.debtAssetId))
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
    [rows, t],
  )
  const collaterals = useMemo(
    () =>
      options &&
      summarizeCollaterals(
        options.filter((o) =>
          isYieldLoopEnabled(o.pair.collateralAssetId, o.pair.debtAssetId),
        ),
      ),
    [options],
  )
  return useMemo(() => ({ options, collaterals }), [options, collaterals])
}

const LoopOptionsContext = createContext<ReturnType<
  typeof useLoopOptionsValue
> | null>(null)

/** Builds the market's loops once for the page; every consumer reads them here. */
export const LoopOptionsProvider: React.FC<PropsWithChildren> = ({
  children,
}) => (
  <LoopOptionsContext.Provider value={useLoopOptionsValue()}>
    {children}
  </LoopOptionsContext.Provider>
)

/**
 * `options` is every enabled loop of the market, `collaterals` one row per
 * collateral of the yield form's; loops that can't open are `unavailable` with
 * a short status in `reason`. Both are null while the reserves load. Needs a
 * LoopOptionsProvider above it.
 */
export const useLoopOptions = () => {
  const value = useContext(LoopOptionsContext)
  if (!value) throw new Error("useLoopOptions needs a LoopOptionsProvider")
  return value
}
