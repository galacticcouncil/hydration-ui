import {
  type MultiplyPairRow,
  useLoopCandidates,
} from "@/modules/strategies/multiply/hooks/useMultiplyPairMetrics"
import {
  sortDebtLoops,
  summarizeCollaterals,
} from "@/modules/strategies/multiply/utils/loops"

type Row = MultiplyPairRow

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
 * Every loop that can open, one row per collateral and its debts; `options`
 * and `collaterals` are null while the reserves load.
 */
export const useLoopOptions = () => {
  const rows = useLoopCandidates()

  // only loops that can open are offered (hidden reserves never get here);
  // a collateral left with none drops out
  const options =
    rows?.flatMap((row): LoopOption[] => {
      const { data, collateralReserve, debtReserve } = row
      if (!data || data.unavailableReason || !collateralReserve || !debtReserve)
        return []
      return [
        {
          ...row,
          data,
          collateralReserve,
          debtReserve,
          collateralAssetId: row.pair.collateralAssetId,
          maxNetApy: data.maxNetApy,
          unavailable: false,
          reason: null,
        },
      ]
    }) ?? null

  return {
    options,
    collaterals: options && summarizeCollaterals(options),
  }
}
