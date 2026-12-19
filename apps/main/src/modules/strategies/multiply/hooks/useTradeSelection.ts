import { getAddressFromAssetId } from "@galacticcouncil/utils"
import { type Hex, zeroAddress } from "viem"

import {
  buildLoop,
  type TradeSide,
} from "@/modules/strategies/multiply/config/pairs"
import {
  useLoopBuilder,
  useMultiplyPairsMetrics,
} from "@/modules/strategies/multiply/hooks/useMultiplyPairMetrics"
import { resolveTradePair } from "@/modules/strategies/multiply/utils/trade"

export const useTradeSelection = (
  side: TradeSide,
  requested: { collateral?: string; debt?: string },
) => {
  const { build } = useLoopBuilder()
  const ids = resolveTradePair(side, requested)
  const built = build(ids.collateralAssetId, ids.debtAssetId)
  const pair =
    built ??
    buildLoop({
      ...ids,
      collateral: getAddressFromAssetId(ids.collateralAssetId) as Hex,
      aCollateral: zeroAddress,
      debt: zeroAddress,
      variableDebt: zeroAddress,
      aCollateralAssetId: 0,
      eMode: 0,
    })
  const [row] = useMultiplyPairsMetrics([pair])

  return { pair, row: built ? row : undefined }
}
