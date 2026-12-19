import {
  findPairByAssets,
  isYieldLoopEnabled,
  MULTIPLY_PAIRS,
  type MultiplyPair,
} from "@/modules/strategies/multiply/config/pairs"
import { useLoopOptions } from "@/modules/strategies/multiply/hooks/useLoopOptions"
import {
  useLoopBuilder,
  useMultiplyPairsMetrics,
} from "@/modules/strategies/multiply/hooks/useMultiplyPairMetrics"
import { resolveLoopSelection } from "@/modules/strategies/multiply/utils/loops"

/**
 * Resolves a requested collateral and debt into a loop, preset or built, with its
 * metrics row. A pair missing from `listed` still gets its metrics.
 */
export const useLoopSelection = (
  requested: { collateral?: string; debt?: string },
  listed: MultiplyPair[],
) => {
  const { build } = useLoopBuilder()
  const { collaterals } = useLoopOptions()

  const selection = resolveLoopSelection({
    collateral: requested.collateral,
    debt: requested.debt,
    presets: MULTIPLY_PAIRS,
    summaries: collaterals,
    canBuild: (collateral, debt) =>
      collateral !== debt &&
      isYieldLoopEnabled(collateral, debt) &&
      !!build(collateral, debt),
  })
  const pair =
    findPairByAssets(
      MULTIPLY_PAIRS,
      selection.collateralAssetId,
      selection.debtAssetId,
    ) ??
    build(selection.collateralAssetId, selection.debtAssetId) ??
    MULTIPLY_PAIRS[0]

  const isListed = listed.some((p) => p.slug === pair.slug)
  const rows = useMultiplyPairsMetrics(isListed ? listed : [...listed, pair])

  return {
    pair,
    selected: rows.find((p) => p.pair.slug === pair.slug)!,
    rows: rows.slice(0, listed.length),
  }
}
