import Big from "big.js"

/** Human units. `spendable` already leaves the tx fee. */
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
