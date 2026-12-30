import Big from "big.js"

import { LOOPER_BUDGET_SWAP_SLIPPAGE } from "@/modules/strategies/looper/config/constants"

const FEE_PCT_BUFFER = 3
// a pool refuses a trade worth a sliver of a six-decimal stable
const MIN_BUDGET_SWAP = 1

type BudgetWallet = {
  balance: string
  decimals: number
  existentialDeposit: string
  /** the pay asset the whole fee budget costs */
  cost?: string
}

const getBudgetSwap = (
  required: Big,
  feeBudget: string,
  { balance, cost }: BudgetWallet,
) => {
  const missing = required.minus(balance)
  if (missing.lte(0)) return null

  const amountOut = missing.gt(MIN_BUDGET_SWAP) ? missing : Big(MIN_BUDGET_SWAP)
  const maxAmountIn =
    cost === undefined
      ? undefined
      : amountOut
          .div(feeBudget)
          .mul(cost)
          .mul(1 + LOOPER_BUDGET_SWAP_SLIPPAGE / 100)

  return { amountOut, maxAmountIn }
}

/** Human units. */
export const getPayLimits = ({
  balance,
  decimals,
  existentialDeposit,
  payAssetId,
  budgetAssetId,
  feeBudget,
  txFee,
  budgetWallet,
}: {
  balance: string
  decimals: number
  existentialDeposit: string
  payAssetId: string
  budgetAssetId: string
  feeBudget: string
  txFee?: { assetId: string; amount: string }
  /** Set when what's missing from the budget is bought with the pay asset. */
  budgetWallet?: BudgetWallet
}) => {
  const fee = Big(txFee?.amount ?? 0).mul(1 + FEE_PCT_BUFFER / 100)
  const isFeeInBudgetAsset = txFee?.assetId === budgetAssetId
  const requiredBudget = Big(feeBudget).plus(isFeeInBudgetAsset ? fee : 0)
  const swap =
    txFee && budgetWallet
      ? getBudgetSwap(requiredBudget, feeBudget, budgetWallet)
      : null

  const left = Big(balance)
    .minus(txFee?.assetId === payAssetId ? fee.plus(existentialDeposit) : 0)
    .minus(payAssetId === budgetAssetId ? feeBudget : 0)
    .minus(swap?.maxAmountIn ?? 0)

  // the fee is taken before the swap runs, so the swap can't pay for it
  const minForFee = fee.plus(budgetWallet?.existentialDeposit ?? 0)
  const isFeeMissing =
    !!swap && isFeeInBudgetAsset && minForFee.gt(budgetWallet?.balance ?? 0)

  return {
    maxBalance: left.gt(0)
      ? left.round(decimals, Big.roundDown).toFixed()
      : "0",
    requiredBudget: txFee && requiredBudget.toFixed(),
    budgetSwap: swap && {
      amountOut: swap.amountOut
        .round(budgetWallet?.decimals, Big.roundUp)
        .toFixed(),
      /** undefined until the cost is known */
      maxAmountIn: swap.maxAmountIn?.round(decimals, Big.roundUp).toFixed(),
    },
    /** what the wallet has to hold to pay the fee, when it holds less */
    missingForFee: isFeeMissing ? minForFee.toFixed() : null,
  }
}
