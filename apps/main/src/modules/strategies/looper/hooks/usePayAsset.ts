import { formatUnits } from "viem"

import { useAccountBalances } from "@/api/balances"
import { useAccountFeePaymentAssetId } from "@/api/payments"
import { type LooperPair } from "@/modules/strategies/looper/config/pairs"
import { getPayMaxBalance } from "@/modules/strategies/looper/utils/pay"
import { useAssets } from "@/providers/assetsProvider"

export const usePayMaxBalance = (pair: LooperPair) => {
  const { getAssetWithFallback } = useAssets()
  const { getTransferableBalance } = useAccountBalances()
  const { isLoading } = useAccountFeePaymentAssetId()
  const { collateralAssetId, feeAssetId, feeBudget } = pair

  return {
    isResolved: !isLoading,
    maxBalance: getPayMaxBalance({
      spendable: formatUnits(
        getTransferableBalance(collateralAssetId),
        getAssetWithFallback(collateralAssetId).decimals,
      ),
      payAssetId: collateralAssetId,
      feeAssetId,
      feeBudget: formatUnits(
        feeBudget,
        getAssetWithFallback(feeAssetId).decimals,
      ),
    }),
  }
}
