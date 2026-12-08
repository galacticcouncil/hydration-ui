import Big from "big.js"

/**
 * What the amount input may spend of the pay asset. `spendable` already leaves
 * the tx fee behind; paying with the fee-budget asset also keeps the budget
 * the open pulls from the wallet. Human-unit strings.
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
