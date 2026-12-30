import Big from "big.js"
import { useEffect, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"

import { useAssetSelectModalAssets } from "@/components/AssetSelectModal/AssetSelectModal.utils"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { type LooperPair } from "@/modules/strategies/looper/config/pairs"
import { type usePayMaxBalance } from "@/modules/strategies/looper/hooks/usePayAsset"
import { useAssets } from "@/providers/assetsProvider"

export const useLoopSwap = (
  pair: LooperPair,
  {
    maxBalance,
    requiredBudget,
  }: Pick<ReturnType<typeof usePayMaxBalance>, "maxBalance" | "requiredBudget">,
) => {
  const { t } = useTranslation("looper")
  const { tradable } = useAssets()
  const { collateralAssetId, feeAssetId } = pair
  const collateral = useResolveAssetDisplay()(collateralAssetId)

  const payOptions = useMemo(
    () => tradable.filter((a) => a.id !== collateralAssetId),
    [collateralAssetId, tradable],
  )
  const { sortedAssets, isLoading } = useAssetSelectModalAssets({
    assets: payOptions,
    search: "",
  })
  const [defaultAssetIn, setDefaultAssetIn] = useState<string | null>(null)
  const topAssetId = sortedAssets[0]?.id ?? ""
  useEffect(() => {
    if (!isLoading && defaultAssetIn === null) setDefaultAssetIn(topAssetId)
  }, [isLoading, defaultAssetIn, topAssetId])

  return {
    swapProps:
      defaultAssetIn === null
        ? null
        : {
            assetIn: defaultAssetIn || undefined,
            assetOut: collateralAssetId,
            lockAssetOut: true,
            assetOutDisplay: {
              symbol: collateral.symbol,
              logoId: collateral.logoId,
            },
            reserveBalance: { assetId: feeAssetId, amount: requiredBudget },
            pendingTitle: t("swap.pending.title", {
              symbol: collateral.symbol,
            }),
            pendingDescription: t("swap.pending.description"),
          },
    clampReceived: (amountOut: string) =>
      Big(amountOut).gt(maxBalance) ? maxBalance : amountOut,
  }
}
