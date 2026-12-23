import {
  findPairByAssets,
  isYieldLoopEnabled,
  LOOPER_PAIRS,
  type LooperPair,
} from "@/modules/strategies/looper/config/pairs"
import {
  useLoopBuilder,
  useLooperPairsMetrics,
} from "@/modules/strategies/looper/hooks/useLooperPairMetrics"
import { useLoopOptions } from "@/modules/strategies/looper/hooks/useLoopOptions"
import { resolveLoopSelection } from "@/modules/strategies/looper/utils/loops"

export const useLoopSelection = (
  requested: { collateral?: string; debt?: string },
  listed: LooperPair[],
) => {
  const { build } = useLoopBuilder()
  const { collaterals } = useLoopOptions()

  const selection = resolveLoopSelection({
    collateral: requested.collateral,
    debt: requested.debt,
    presets: LOOPER_PAIRS,
    summaries: collaterals,
    canBuild: (collateral, debt) =>
      collateral !== debt &&
      isYieldLoopEnabled(collateral, debt) &&
      !!build(collateral, debt),
  })
  const pair =
    findPairByAssets(
      LOOPER_PAIRS,
      selection.collateralAssetId,
      selection.debtAssetId,
    ) ??
    build(selection.collateralAssetId, selection.debtAssetId) ??
    LOOPER_PAIRS[0]

  const isListed = listed.some((p) => p.slug === pair.slug)
  const rows = useLooperPairsMetrics(isListed ? listed : [...listed, pair])

  return {
    pair,
    selected: rows.find((p) => p.pair.slug === pair.slug)!,
    rows: rows.slice(0, listed.length),
  }
}
