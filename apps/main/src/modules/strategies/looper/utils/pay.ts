import Big from "big.js"

/** Juicer's buffer: absorbs fee moves after the estimate. */
const FEE_PCT_BUFFER = 3

/**
 * Human units. Without `txFee` the fee isn't known yet, so neither is what an
 * open needs; `maxBalance` then only holds validation at the wallet balance.
 */
export const getPayLimits = ({
  balance,
  decimals,
  existentialDeposit,
  payAssetId,
  budgetAssetId,
  feeBudget,
  txFee,
}: {
  balance: string
  decimals: number
  existentialDeposit: string
  payAssetId: string
  budgetAssetId: string
  feeBudget: string
  txFee?: { assetId: string; amount: string }
}) => {
  const fee = Big(txFee?.amount ?? 0).mul(1 + FEE_PCT_BUFFER / 100)
  const left = Big(balance)
    .minus(txFee?.assetId === payAssetId ? fee.plus(existentialDeposit) : 0)
    .minus(payAssetId === budgetAssetId ? feeBudget : 0)

  return {
    maxBalance: left.gt(0)
      ? left.round(decimals, Big.roundDown).toFixed()
      : "0",
    requiredBudget:
      txFee &&
      (txFee.assetId === budgetAssetId
        ? fee.plus(feeBudget).toFixed()
        : feeBudget),
  }
}
