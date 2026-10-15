import { Alert, Button, Flex, Text } from "@galacticcouncil/ui/components"
import {
  useAccount,
  useWeb3ConnectModal,
  WalletMode,
} from "@galacticcouncil/web3-connect"
import { useQuery } from "@tanstack/react-query"
import Big from "big.js"
import { FC, useEffect, useState } from "react"
import { useFormContext } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { pick } from "remeda"
import { useShallow } from "zustand/shallow"

import { healthFactorQuery } from "@/api/aave"
import { useIcePair } from "@/api/ice"
import { bestSellQuery } from "@/api/trade"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { HealthFactorRiskWarning } from "@/modules/money-market/health-factor/HealthFactorRiskWarning"
import { TradeFormShell } from "@/modules/trade/swap/components/TradeFormShell/TradeFormShell"
import { TradeFormSubmit } from "@/modules/trade/swap/components/TradeFormSubmit"
import { DcaLimitedBudgetFields } from "@/modules/trade/swap/sections/DCA/DcaLimitedBudgetFields"
import { DcaPriceImpactWarning } from "@/modules/trade/swap/sections/DCA/DcaPriceImpactWarning"
import { useXcRecipientValidation } from "@/modules/trade/swap/sections/XcSwap/hooks/useXcRecipientValidation"
import { useSubmitXcTwap } from "@/modules/trade/swap/sections/XcTwap/hooks/useSubmitXcTwap"
import {
  getXcOrderLoss,
  XC_TWAP_MIN_ORDERS,
} from "@/modules/trade/swap/sections/XcTwap/utils/orders"
import { XcTwapFormValues } from "@/modules/trade/swap/sections/XcTwap/XcTwap.form"
import { XcTwapFields } from "@/modules/trade/swap/sections/XcTwap/XcTwapFields"
import { useXcTwap } from "@/modules/trade/swap/sections/XcTwap/XcTwapProvider"
import { XcTwapSummary } from "@/modules/trade/swap/sections/XcTwap/XcTwapSummary"
import { XcTwapTradeMeta } from "@/modules/trade/swap/sections/XcTwap/XcTwapTradeMeta"
import { useRpcProvider } from "@/providers/rpcProvider"
import { useTradeSettings } from "@/states/tradeSettings"
import { NATIVE_EVM_ASSET_ID } from "@/utils/consts"
import { toDecimal } from "@/utils/formatting"
import { maxBalanceError } from "@/utils/validators"

export const XcTwapForm: FC = () => {
  const { t } = useTranslation(["common", "trade"])
  const rpc = useRpcProvider()
  const { account } = useAccount()
  const { toggle } = useWeb3ConnectModal()
  const {
    isWalletCompatible,
    estimate,
    estimateParams,
    isEstimateLoading,
    estimateAlert,
    tranches,
  } = useXcTwap()
  const { watch, formState, handleSubmit } = useFormContext<XcTwapFormValues>()
  const { submit, isSubmitting } = useSubmitXcTwap(
    estimateParams,
    watch("payoutEvery"),
  )

  const [sellAsset, sellAmount, destChain, buyAsset, destAddress] = watch([
    "sellAsset",
    "sellAmount",
    "destChain",
    "buyAsset",
    "destAddress",
  ])
  const nearAccountStatus = useXcRecipientValidation(destChain, destAddress)
  const isNearRecipientReady =
    nearAccountStatus === "notApplicable" || nearAccountStatus === "exists"

  const [debouncedAmount, isAmountSynced] = useDebouncedValue(sellAmount)
  // Nothing arrives on Hydration, so only the sold side moves the health factor
  const { data: healthFactor, isLoading: isHealthFactorLoading } = useQuery(
    healthFactorQuery(rpc, {
      fromAsset: sellAsset,
      fromAmount: debouncedAmount,
      toAsset: null,
      toAmount: "0",
      address: account?.address ?? "",
    }),
  )

  const {
    dca: { slippage },
  } = useTradeSettings(useShallow(pick(["dca"])))

  const { data: orderSwap, isLoading: isOrderSwapLoading } = useQuery(
    bestSellQuery(rpc, {
      assetIn: sellAsset?.id ?? "",
      assetOut: NATIVE_EVM_ASSET_ID,
      amountIn:
        estimate && sellAsset
          ? toDecimal(estimate.amountInPerTrade, sellAsset.decimals)
          : "",
    }),
  )

  // The intent sells into WETH on Hydration before it's bridged
  const { hasNoRoute, isLoading: isRouteLoading } = useIcePair(
    sellAsset?.id,
    NATIVE_EVM_ASSET_ID,
  )

  const orderLoss =
    orderSwap && estimate && !estimate.errors.length && !hasNoRoute
      ? getXcOrderLoss(orderSwap, slippage)
      : null

  const [orderLossAccepted, setOrderLossAccepted] = useState(false)
  const [healthFactorRiskAccepted, setHealthFactorRiskAccepted] =
    useState(false)

  useEffect(() => {
    const subscription = watch((_, { type }) => {
      if (type !== "change") return

      setOrderLossAccepted(false)
      setHealthFactorRiskAccepted(false)
    })

    return () => subscription.unsubscribe()
  }, [watch])

  const sellAmountError = formState.errors.sellAmount?.message

  const isFormValid =
    formState.isValid &&
    isNearRecipientReady &&
    !!estimate &&
    !estimate.errors.length &&
    !estimateAlert &&
    !hasNoRoute &&
    !!orderLoss &&
    orderLoss.level !== "error"

  const isOrderLossCheckSatisfied =
    orderLoss?.level !== "warning" || orderLossAccepted

  const isHealthFactorConsentRequired =
    !!healthFactor?.isUserConsentRequired &&
    healthFactor.hasChanged &&
    healthFactor.future < healthFactor.current

  const isHealthFactorCheckSatisfied =
    !isHealthFactorConsentRequired || healthFactorRiskAccepted

  const shouldRenderHealthFactorWarning =
    isFormValid &&
    isHealthFactorConsentRequired &&
    Big(healthFactor.future).gt(1)

  // First blocking reason wins; the EVM gate replaces the button below
  const disabledLabel = (() => {
    if (!destAddress.trim()) return t("trade:xc.swap.cta.selectRecipient")
    if (nearAccountStatus === "missing")
      return t("trade:xc.swap.error.nearAccountNotFound")
    if (nearAccountStatus === "unavailable")
      return t("trade:xc.swap.cta.nearAccountCheckFailed")
    if (sellAmountError && sellAmountError !== maxBalanceError) {
      // Told apart by message, as maxBalanceError is in TradeFormSubmit
      return sellAmountError === t("trade:xc.twap.error.belowEd")
        ? t("trade:xc.twap.cta.orderTooSmall")
        : t("trade:xc.twap.cta.minBudget")
    }
    // A blocking alert reads as "Trade unavailable"
    if (!isFormValid) return undefined
    if (!isHealthFactorCheckSatisfied)
      return t("trade:xc.swap.cta.acceptHealthFactor")
    return undefined
  })()

  const alertMessage = (() => {
    if (hasNoRoute) return t("trade:intent.errors.noRoute")
    switch (estimateAlert) {
      case "unpriced":
        return t("trade:xc.twap.error.unpriced", {
          symbol: buyAsset?.symbol,
          chain: destChain?.name,
        })
      case "gasSpike":
        return t("trade:xc.twap.error.gasSpike")
      case "estimateFailed":
        return t("trade:xc.twap.error.estimateFailed")
      default:
        return null
    }
  })()

  return (
    <form onSubmit={handleSubmit(submit)}>
      <TradeFormShell
        fields={<XcTwapFields />}
        submit={
          isWalletCompatible ? (
            <TradeFormSubmit
              isEnabled={
                isFormValid &&
                isOrderLossCheckSatisfied &&
                isHealthFactorCheckSatisfied
              }
              isSubmitting={isSubmitting}
              isLoading={
                isSubmitting ||
                isEstimateLoading ||
                isOrderSwapLoading ||
                isRouteLoading ||
                // No result reads as "no consent needed", so wait for it
                isHealthFactorLoading ||
                !isAmountSynced ||
                formState.isValidating
              }
              disabledLabel={disabledLabel}
            >
              {t("schedule")}
            </TradeFormSubmit>
          ) : (
            <Button
              size="large"
              variant="secondary"
              width="100%"
              onClick={() => toggle(WalletMode.EVM)}
            >
              <Text fs="p3">{t("connectWallet.evm")}</Text>
            </Button>
          )
        }
        summary={
          (isEstimateLoading || (estimate && !estimate.errors.length)) && (
            <XcTwapTradeMeta
              priceImpactPct={
                isEstimateLoading ? undefined : orderSwap?.priceImpactPct
              }
              healthFactor={
                sellAmountError === maxBalanceError ? undefined : healthFactor
              }
            />
          )
        }
      >
        {/* Shares the field names DCA uses; no open budget or limit price */}
        <DcaLimitedBudgetFields autoOrders={tranches ?? XC_TWAP_MIN_ORDERS} />
        <XcTwapSummary />
        <Flex
          direction="column"
          gap="s"
          py="l"
          sx={{ "&:empty": { display: "none" } }}
        >
          {alertMessage && <Alert variant="error" description={alertMessage} />}
          {orderLoss?.level === "error" && (
            <Alert
              variant="error"
              description={t("trade:xc.twap.error.orderLoss", {
                percentage: orderLoss.pct,
              })}
            />
          )}
          {orderLoss?.level === "warning" && (
            <DcaPriceImpactWarning
              canContinue={isFormValid}
              message={t("trade:xc.twap.warning.orderLoss", {
                percentage: orderLoss.pct,
              })}
              accepted={orderLossAccepted}
              onAcceptedChange={setOrderLossAccepted}
            />
          )}
          {shouldRenderHealthFactorWarning && (
            <HealthFactorRiskWarning
              canContinue={isFormValid}
              message={t("healthFactor.warning")}
              accepted={healthFactorRiskAccepted}
              isUserConsentRequired={healthFactor.isUserConsentRequired}
              onAcceptedChange={setHealthFactorRiskAccepted}
            />
          )}
        </Flex>
      </TradeFormShell>
    </form>
  )
}
