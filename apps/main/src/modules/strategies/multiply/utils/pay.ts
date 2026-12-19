import Big from "big.js"

/**
 * What the amount input may spend, in human units. `spendable` already leaves the tx
 * fee; paying with the fee-budget asset also keeps the budget the open pulls.
 */
export const getPayMaxBalance = ({
  spendable,
  payAssetId,
  feeAssetId,
  feeBudget,
}: {
  spendable: string
  payAssetId: string
  feeAssetId: string
  feeBudget: string
}) => {
  if (payAssetId !== feeAssetId) return spendable
  const left = Big(spendable || "0").minus(feeBudget)
  return left.gt(0) ? left.toString() : "0"
}
