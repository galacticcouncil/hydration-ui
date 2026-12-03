import {
  hasAcknowledgement,
  hasBlocker,
} from "@galacticcouncil/money-market/core"
import {
  moneyMarketKeys,
  useAccountSummary,
  useMoneyMarket,
  useReserveSummaries,
  useSupplyAssessment,
} from "@galacticcouncil/money-market/react"
import { DOT_ASSET_ID } from "@galacticcouncil/utils"
import { useAccount } from "@galacticcouncil/web3-connect"
import { standardSchemaResolver } from "@hookform/resolvers/standard-schema"
import { useQuery } from "@tanstack/react-query"
import Big from "big.js"
import { useForm } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { Address } from "viem"
import * as z from "zod/v4"

import { TAssetData, TErc20AToken } from "@/api/assets"
import { useAccountBalances } from "@/api/balances"
import { bestSellWithTxQuery } from "@/api/trade"
import { VDOT_MINT_TOO_SMALL_ERROR, vdotMintSupplyQuery } from "@/api/vdot"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { useRefreshMarket } from "@/modules/money-market/actions/useRefreshMarket"
import { useUserAddress } from "@/modules/money-market/hooks"
import { useFormMaxBalanceWithFee } from "@/modules/transactions/hooks/useFormMaxBalanceWithFee"
import { useRpcProvider } from "@/providers/rpcProvider"
import { useTradeSettings } from "@/states/tradeSettings"
import { useTransactionsStore } from "@/states/transactions"
import { scaleHuman, toBigInt } from "@/utils/formatting"
import {
  maxBalanceError,
  positive,
  required,
  validateMaxBalance,
} from "@/utils/validators"

export type SupplyVdotFormValues = {
  amount: string
  asset: TAssetData
  acknowledged: boolean
}

type SupplyVdotArgs = {
  /** vDOT's reserve address */
  reserveAsset: Address
  initialAsset: TAssetData
  vdot: TAssetData
  aToken: TErc20AToken
  onSubmitted: () => void
}

const isAsset = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/**
 * Supplies vDOT from the wallet (a router trade into its aToken), or mints it
 * from DOT through Bifrost and supplies it on the user's behalf (SDK route).
 */
export const useSupplyVdot = ({
  reserveAsset,
  initialAsset,
  vdot,
  aToken,
  onSubmitted,
}: SupplyVdotArgs) => {
  const { t } = useTranslation(["borrow", "common"])
  const rpc = useRpcProvider()
  const { account } = useAccount()
  const address = account?.address ?? ""
  const user = useUserAddress()
  const { market } = useMoneyMarket()
  const refreshMarket = useRefreshMarket()
  const createTransaction = useTransactionsStore((s) => s.createTransaction)
  const { getTransferableBalance } = useAccountBalances()
  const {
    swap: {
      single: { swapSlippage },
    },
  } = useTradeSettings()

  // The mint's XCM withdraw keeps the account alive, so DOT's ED stays behind
  const getBalance = (asset: TAssetData) => {
    const balance = scaleHuman(getTransferableBalance(asset.id), asset.decimals)
    if (asset.id !== DOT_ASSET_ID) return balance

    const ed = scaleHuman(asset.existentialDeposit, asset.decimals)
    return Big.max(0, Big(balance).minus(ed)).toString()
  }

  const form = useSupplyVdotForm({ asset: initialAsset, getBalance })
  const [amount, asset, acknowledged] = form.watch([
    "amount",
    "asset",
    "acknowledged",
  ])
  const [debouncedAmount, isAmountSynced] = useDebouncedValue(amount)

  const isMint = asset.id === DOT_ASSET_ID
  const canQuote =
    Big(debouncedAmount || "0").gt(0) &&
    validateMaxBalance(getBalance(asset), debouncedAmount)

  const {
    data: mintQuote,
    error: mintError,
    isFetching: isMintFetching,
  } = useQuery(
    vdotMintSupplyQuery(rpc, {
      address,
      amount:
        isMint && canQuote ? toBigInt(debouncedAmount, asset.decimals) : 0n,
    }),
  )

  const { data: trade, isFetching: isTradeFetching } = useQuery(
    bestSellWithTxQuery(rpc, {
      assetIn: vdot.id,
      assetOut: aToken.id,
      amountIn: !isMint && canQuote ? debouncedAmount : "0",
      slippage: swapSlippage,
      address,
    }),
  )

  const quote = !isAmountSynced
    ? undefined
    : isMint
      ? mintQuote && {
          tx: mintQuote.get(),
          supplied: mintQuote.plan.supplyAmount,
        }
      : trade?.tx && {
          tx: trade.tx,
          supplied: toBigInt(debouncedAmount, vdot.decimals),
        }

  const isQuoteLoading =
    !isAmountSynced || (isMint ? isMintFetching : isTradeFetching)
  const suppliedHuman = quote ? scaleHuman(quote.supplied, vdot.decimals) : "0"

  const routeFees = mintQuote
    ? scaleHuman(
        mintQuote.plan.budgets.hydration +
          mintQuote.plan.budgets.assetHub +
          mintQuote.plan.budgets.bifrost,
        asset.decimals,
      )
    : undefined

  const mintErrorMessage =
    isMint && mintError && isAmountSynced
      ? mintError.message.startsWith(VDOT_MINT_TOO_SMALL_ERROR)
        ? t("supply.vdot.error.amountTooSmall")
        : t("supply.vdot.error.quote")
      : undefined

  // The quote's own tx prices the fee, so the fee-aware max only exists once quoted
  const { getMaxBalance } = useFormMaxBalanceWithFee(quote?.tx ?? null)
  const maxBalance = quote
    ? Big.min(getMaxBalance(asset), getBalance(asset)).toString()
    : getBalance(asset)
  const isFeeShortfall = !!quote && !validateMaxBalance(maxBalance, amount)

  // Assessed on the vDOT the quote supplies, which is what reaches the pool
  const assessment = useSupplyAssessment({
    user,
    asset: reserveAsset,
    amount: suppliedHuman,
    spendable: suppliedHuman,
  })
  const current = useAccountSummary(user)
  const { data: summaries } = useReserveSummaries()
  const summary = summaries?.find((s) =>
    isAsset(s.underlyingAsset, reserveAsset),
  )

  const findings = assessment.data?.findings ?? []
  const isAssessing = !!user && assessment.isPending
  const projectedPosition = assessment.data?.projection.positions.find((p) =>
    isAsset(p.underlyingAsset, reserveAsset),
  )

  const toastParams = isMint
    ? { amount, symbol: asset.symbol }
    : { amount: suppliedHuman, symbol: vdot.symbol }
  const toasts = isMint
    ? {
        submitted: t("supply.vdot.toast.submitted", toastParams),
        success: t("supply.vdot.toast.success", {
          amount: suppliedHuman,
          symbol: vdot.symbol,
        }),
      }
    : {
        submitted: t("supply.toast.submitted", toastParams),
        success: t("supply.toast.success", toastParams),
      }

  const onSubmit = async () => {
    if (!quote) throw new Error("vDOT supply not quoted")

    await createTransaction(
      {
        tx: quote.tx,
        toasts,
        activity: "lend",
        invalidateQueries: [[...moneyMarketKeys.market(market.market)]],
      },
      {
        onSubmitted,
        // The mint's supply lands 1–2 min after inclusion; this refreshes the trade path
        onSuccess: () => refreshMarket({ delayedOnly: true }),
      },
    )
  }

  const canSubmit =
    form.formState.isValid &&
    !!quote &&
    !isFeeShortfall &&
    !hasBlocker(findings) &&
    (!hasAcknowledgement(findings) || acknowledged)

  return {
    form,
    isMint,
    maxBalance,
    onSubmit,
    summary,
    findings,
    isAssessing,
    currentHealthFactor: current.data?.account.healthFactor,
    projectedHealthFactor: assessment.data?.projection.account.healthFactor,
    isHealthFactorLoading: isAssessing || current.isPending || isQuoteLoading,
    isCollateral: !!projectedPosition?.usageAsCollateralEnabledOnUser,
    isQuoteLoading,
    isQuoted: !!quote,
    suppliedHuman,
    routeFees,
    mintErrorMessage,
    isFeeShortfall,
    canSubmit,
    hasUser: !!user,
  }
}

const useSupplyVdotForm = ({
  asset,
  getBalance,
}: {
  asset: TAssetData
  getBalance: (asset: TAssetData) => string
}) =>
  useForm<SupplyVdotFormValues>({
    mode: "onChange",
    defaultValues: { amount: "", asset, acknowledged: false },
    resolver: standardSchemaResolver(
      z
        .object({
          amount: required.pipe(positive),
          asset: z.custom<TAssetData>(),
          acknowledged: z.boolean(),
        })
        .refine(
          (form) => validateMaxBalance(getBalance(form.asset), form.amount),
          { error: maxBalanceError, path: ["amount"] },
        ),
    ),
  })
