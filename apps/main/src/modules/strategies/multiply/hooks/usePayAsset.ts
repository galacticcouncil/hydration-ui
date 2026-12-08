import { formatUnits } from "viem"

import { useAccountBalances } from "@/api/balances"
import { useAccountFeePaymentAssetId } from "@/api/payments"
import { type MultiplyPair } from "@/modules/strategies/multiply/config/pairs"
import { getPayMaxBalance } from "@/modules/strategies/multiply/utils/pay"
import { useAssets } from "@/providers/assetsProvider"

/**
 * What the amount input may spend of the collateral, in human units: its
 * transferable balance, less the fee budget when it is the pair's fee asset.
 * The open is a single EVM batch, so its fee isn't reserved here. While the
 * account's fee asset loads `isResolved` is false; MAX and submit wait for it.
 */
export const usePayMaxBalance = (pair: MultiplyPair) => {
  const { getAssetWithFallback } = useAssets()
  const { getTransferableBalance } = useAccountBalances()
  const { isLoading } = useAccountFeePaymentAssetId()
  const { collateralAssetId, feeAssetId, feeBudget } = pair

  return {
    isResolved: !isLoading,
    // the fee math is not bound to the asset's decimals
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
