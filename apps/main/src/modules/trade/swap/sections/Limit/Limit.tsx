import { Alert, Box } from "@galacticcouncil/ui/components"
import { useSearch } from "@tanstack/react-router"
import Big from "big.js"
import { FC, useEffect, useState } from "react"
import { FormProvider, useFormContext } from "react-hook-form"
import { useTranslation } from "react-i18next"

import { useIcePair } from "@/api/ice"
import { HealthFactorRiskWarning } from "@/modules/money-market/health-factor/HealthFactorRiskWarning"
import { TradeFormShell } from "@/modules/trade/swap/components/TradeFormShell/TradeFormShell"
import { TradeFormSubmit } from "@/modules/trade/swap/components/TradeFormSubmit"
import { LimitFields } from "@/modules/trade/swap/sections/Limit/LimitFields"
import { LimitFooterNote } from "@/modules/trade/swap/sections/Limit/LimitFooterNote"
import { LimitOrderSettings } from "@/modules/trade/swap/sections/Limit/LimitOrderSettings"
import { LimitPriceField } from "@/modules/trade/swap/sections/Limit/LimitPriceField"
import { LimitSummary } from "@/modules/trade/swap/sections/Limit/LimitSummary"
import { useLimitCascade } from "@/modules/trade/swap/sections/Limit/useLimitCascade"
import {
  LimitFormValues,
  useLimitForm,
} from "@/modules/trade/swap/sections/Limit/useLimitForm"
import { useLimitHealthFactor } from "@/modules/trade/swap/sections/Limit/useLimitHealthFactor"
import { useSubmitLimitOrder } from "@/modules/trade/swap/sections/Limit/useSubmitLimitOrder"
import { useMaxSellAmount } from "@/modules/trade/swap/sections/XcSwap/hooks/useMaxSellAmount"

export const Limit: FC = () => {
  const { assetIn, assetOut } = useSearch({ from: "/trade/_history" })

  // Leaves room for the fee when the sell asset is the fee payment asset
  const {
    maxSwapSellBalance: maxSellBalance,
    isMaxSwapSellBalanceLoading: isMaxSellBalanceLoading,
  } = useMaxSellAmount({ assetIn, assetOut, isIntentOnly: true })

  const form = useLimitForm({
    assetIn,
    assetOut,
    maxSellBalance,
    isMaxSellBalanceLoading,
  })

  return (
    <FormProvider {...form}>
      <LimitForm maxSellBalance={maxSellBalance} />
    </FormProvider>
  )
}

type LimitFormProps = {
  readonly maxSellBalance: string
}

const LimitForm: FC<LimitFormProps> = ({ maxSellBalance }) => {
  const { t } = useTranslation(["trade", "common"])
  const form = useFormContext<LimitFormValues>()
  const submitLimitOrder = useSubmitLimitOrder()

  const { quotedPrice, isRecalculating, ...cascade } = useLimitCascade()

  const [sellAsset, buyAsset, buyAmount] = form.watch([
    "sellAsset",
    "buyAsset",
    "buyAmount",
  ])

  const { hasNoRoute, isLoading: isRouteLoading } = useIcePair(
    sellAsset?.id,
    buyAsset?.id,
  )

  const hasBuyAmount = !!buyAmount && Big(buyAmount).gt(0)

  const { healthFactor, isLoading: isHealthFactorLoading } =
    useLimitHealthFactor()

  const [healthFactorRiskAccepted, setHealthFactorRiskAccepted] =
    useState(false)

  const { watch } = form
  useEffect(() => {
    const subscription = watch((_, { type }) => {
      if (type === "change") setHealthFactorRiskAccepted(false)
    })

    return () => subscription.unsubscribe()
  }, [watch])

  const isFormValid = form.formState.isValid && hasBuyAmount && !hasNoRoute

  const isHealthFactorConsentRequired =
    !!healthFactor &&
    healthFactor.isUserConsentRequired &&
    healthFactor.hasChanged &&
    healthFactor.future < healthFactor.current

  const isHealthFactorCheckSatisfied =
    !isHealthFactorConsentRequired || healthFactorRiskAccepted

  const shouldRenderHealthFactorWarning =
    isHealthFactorConsentRequired && Big(healthFactor.future).gt(1)

  const disabledLabel = !hasBuyAmount
    ? t("limit.cta.enterBuyAmount")
    : isFormValid && !isHealthFactorCheckSatisfied
      ? t("xc.swap.cta.acceptHealthFactor")
      : undefined

  return (
    <form
      onSubmit={form.handleSubmit((values) => submitLimitOrder.mutate(values))}
    >
      <TradeFormShell
        fields={<LimitFields {...cascade} maxSellBalance={maxSellBalance} />}
        submit={
          <TradeFormSubmit
            isLoading={
              submitLimitOrder.isPending ||
              isRecalculating ||
              isRouteLoading ||
              isHealthFactorLoading
            }
            isEnabled={isFormValid && isHealthFactorCheckSatisfied}
            isSubmitting={submitLimitOrder.isPending}
            disabledLabel={disabledLabel}
          >
            {t("limit.submit")}
          </TradeFormSubmit>
        }
        summary={
          <>
            <LimitSummary healthFactor={healthFactor} />
            <LimitFooterNote />
          </>
        }
      >
        <LimitPriceField quotedPrice={quotedPrice} />
        <LimitOrderSettings />
        {hasNoRoute && (
          <Box py="l">
            <Alert variant="error" description={t("intent.errors.noRoute")} />
          </Box>
        )}
        {shouldRenderHealthFactorWarning && (
          <HealthFactorRiskWarning
            py="l"
            canContinue={isFormValid}
            message={t("common:healthFactor.warning")}
            accepted={healthFactorRiskAccepted}
            isUserConsentRequired={healthFactor.isUserConsentRequired}
            onAcceptedChange={setHealthFactorRiskAccepted}
          />
        )}
      </TradeFormShell>
    </form>
  )
}
