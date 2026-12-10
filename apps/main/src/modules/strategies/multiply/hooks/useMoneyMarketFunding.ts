import {
  buildWithdraw,
  hasAcknowledgement,
  hasBlocker,
} from "@galacticcouncil/money-market/core"
import {
  useAccountSummary,
  useMoneyMarket,
  useWithdrawAssessment,
} from "@galacticcouncil/money-market/react"
import Big from "big.js"
import { useCallback, useEffect, useState } from "react"
import { formatUnits, type Hex } from "viem"

import { useAccountBalances } from "@/api/balances"
import { useUserAddress } from "@/modules/money-market/hooks"
import { type BatchEvmCall } from "@/modules/strategies/bil/hooks/useVaultWrites"
import { MULTIPLY_WITHDRAW_GAS } from "@/modules/strategies/multiply/config/constants"
import { type MultiplyPair } from "@/modules/strategies/multiply/config/pairs"
import { usePayMaxBalance } from "@/modules/strategies/multiply/hooks/usePayAsset"
import { getMoneyMarketShortfall } from "@/modules/strategies/multiply/utils/funding"
import { useAssets } from "@/providers/assetsProvider"

// the health factor the money market reports for an account without debt
const NO_DEBT_HF = "-1"

/**
 * The collateral the user can loop: the wallet's, plus what the money market
 * lets them withdraw of their supply (2-Pool-HUSDT is supplied as HUSDT). The
 * wallet goes first; `fromMoneyMarket` is the rest, assessed against the main
 * account's health factor with the money market's own rules. Human units.
 */
export const useMoneyMarketFunding = (pair: MultiplyPair, amount: string) => {
  const user = useUserAddress()
  const { getRelatedAToken } = useAssets()
  const { getTransferableBalance } = useAccountBalances()
  const payMax = usePayMaxBalance(pair)

  const aToken = getRelatedAToken(pair.collateralAssetId)
  // already capped where the account's health factor allows
  const supplied = aToken
    ? formatUnits(getTransferableBalance(aToken.id), aToken.decimals)
    : "0"
  const wallet = payMax.maxBalance
  const fromMoneyMarket = getMoneyMarketShortfall(amount, wallet)
  const withdraws = Big(fromMoneyMarket).gt(0)

  const assessment = useWithdrawAssessment({
    user,
    asset: pair.collateral,
    amount: fromMoneyMarket,
    spendable: supplied,
  })
  const current = useAccountSummary(user)

  const withdrawable = aToken ? (assessment.data?.max ?? "0") : "0"
  const findings = withdraws ? (assessment.data?.findings ?? []) : []
  const currentHf = current.data?.account.healthFactor
  const projectedHf = assessment.data?.projection.account.healthFactor
  const lowersHf =
    withdraws &&
    !!currentHf &&
    !!projectedHf &&
    projectedHf !== NO_DEBT_HF &&
    Big(projectedHf).toFixed(2) !== Big(currentHf).toFixed(2)

  const [acknowledged, setAcknowledged] = useState(false)
  // a new amount is a new risk to accept
  useEffect(() => setAcknowledged(false), [fromMoneyMarket])

  return {
    wallet,
    /** what the user holds: the wallet and the transferable supply */
    balance: Big(wallet).plus(supplied).toString(),
    /** what MAX takes: the supply only down to the money market's HF 1.01 */
    max: Big(wallet).plus(withdrawable).toString(),
    fromMoneyMarket,
    withdraws,
    findings,
    healthFactor: lowersHf
      ? { current: currentHf, projected: projectedHf }
      : null,
    acknowledged,
    setAcknowledged,
    isResolved: payMax.isResolved && (!user || !assessment.isPending),
    isBlocked:
      withdraws &&
      (hasBlocker(findings) || (hasAcknowledgement(findings) && !acknowledged)),
  }
}

export type MoneyMarketFunding = ReturnType<typeof useMoneyMarketFunding>

/** The call that withdraws `amount` (base units) of the collateral into the wallet. */
export const useMoneyMarketWithdrawCall = (pair: MultiplyPair) => {
  const { market } = useMoneyMarket()
  const user = useUserAddress()

  return useCallback(
    (amount: bigint): BatchEvmCall[] => {
      if (amount <= 0n || !user) return []
      return buildWithdraw({
        market,
        asset: pair.collateral,
        amount,
        to: user,
        gas: { gasLimit: MULTIPLY_WITHDRAW_GAS },
      }).map(({ to, data, abi, gasLimit }) => ({
        to: to as Hex,
        data: data as Hex,
        abi: [...abi],
        gas: gasLimit,
      }))
    },
    [market, user, pair.collateral],
  )
}
