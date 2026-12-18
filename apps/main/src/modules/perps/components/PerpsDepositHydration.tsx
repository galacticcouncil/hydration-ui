import {
  Alert,
  Button,
  Stack,
  Summary,
  SummaryRow,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { FC, useEffect, useState } from "react"
import { Controller, FormProvider } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { useDebounce } from "react-use"

import { AssetSelect } from "@/components/AssetSelect/AssetSelect"
import { usePerpsDepositHydrationForm } from "@/modules/perps/components/PerpsDepositHydration.form"
import {
  getDepositErrorMessage,
  pickPrimaryDepositError,
  usePerpsDepositQuote,
  usePerpsDepositRoute,
  usePerpsDepositSubmit,
} from "@/modules/perps/components/PerpsDepositHydration.utils"
import { scaleHuman } from "@/utils/formatting"

const QUOTE_DEBOUNCE_MS = 400

type PerpsDepositHydrationProps = {
  /** Called once the deposit is signed; its status continues in the toasts. */
  readonly onSubmitted: () => void
}

export const PerpsDepositHydration: FC<PerpsDepositHydrationProps> = ({
  onSubmitted,
}) => {
  const { t } = useTranslation(["trade", "common", "perps"])
  const { t: tPerps } = useTranslation("perps")
  const [usdcId, setUsdcId] = useState<string>()
  const route = usePerpsDepositRoute(usdcId)
  const form = usePerpsDepositHydrationForm(route.balance)
  const { deposit, isPending } = usePerpsDepositSubmit(route, {
    onSubmitted: () => {
      form.reset()
      onSubmitted()
    },
  })

  // The resolver reads the latest balance, but an amount checked before the
  // balances loaded keeps its max-balance error until it is validated again.
  useEffect(() => {
    if (form.getValues("amount")) form.trigger("amount")
  }, [route.balance, form])

  const amount = form.watch("amount")
  const isAmountValid = form.formState.isValid
  const [quotedAmount, setQuotedAmount] = useState("")
  useDebounce(
    () => setQuotedAmount(isAmountValid ? amount : ""),
    QUOTE_DEBOUNCE_MS,
    [amount, isAmountValid],
  )

  const quote = usePerpsDepositQuote(route, quotedAmount)
  const trade = quotedAmount ? quote.data : undefined
  const tradeError = trade ? pickPrimaryDepositError(trade.errors) : null
  const { output, bridged } = route

  const canSubmit =
    !!trade &&
    !tradeError &&
    isAmountValid &&
    quotedAmount === amount &&
    !quote.isFetching &&
    !isPending

  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(({ amount }) => deposit(amount))}>
        <Stack gap="m">
          <Controller
            control={form.control}
            name="amount"
            render={({ field, fieldState }) => (
              <AssetSelect
                label={t("perps:deposit.amount")}
                assets={route.usdcs}
                selectedAsset={route.usdc}
                setSelectedAsset={(asset) => setUsdcId(asset.id)}
                value={field.value}
                onChange={field.onChange}
                amountError={fieldState.error?.message}
              />
            )}
          />

          {trade && output && !tradeError && (
            <Summary>
              <SummaryRow
                label={t("perps:deposit.receive")}
                content={t("common:currency", {
                  value: scaleHuman(trade.amountOut, output.decimals),
                  symbol: output.symbol,
                })}
                loading={quote.isFetching}
              />
              <SummaryRow
                label={t("market.summary.minReceived")}
                tooltip={t("market.summary.minReceived.tooltip")}
                content={t("common:currency", {
                  value: scaleHuman(trade.minAmountOut, output.decimals),
                  symbol: output.symbol,
                })}
              />
              <SummaryRow
                label={t("market.summary.estTradeFees")}
                tooltip={t("market.summary.estTradeFees.tooltip")}
                content={`${t("common:currency", {
                  value: trade.feeUsd,
                  maximumFractionDigits: null,
                })} ${t("common:parenthesized", {
                  value: t("common:percent", { value: trade.feePct }),
                })}`}
              />
              {bridged && trade.wethLeftover > 0n && (
                <SummaryRow
                  label={t("perps:deposit.leftover")}
                  tooltip={t("perps:deposit.leftover.tooltip")}
                  content={t("common:currency", {
                    value: scaleHuman(trade.wethLeftover, bridged.decimals),
                    symbol: bridged.symbol,
                  })}
                />
              )}
              <SummaryRow
                label={t("perps:deposit.estimatedTime")}
                content={t("common:interval.short", {
                  value: trade.timeEstimate * 1000,
                })}
              />
            </Summary>
          )}

          {(tradeError || quote.isError) && (
            <Alert
              variant="error"
              title={
                tradeError
                  ? getDepositErrorMessage(tradeError, tPerps)
                  : t("perps:deposit.error.quoteFailed")
              }
            />
          )}

          <Text fs="p6" color={getToken("text.medium")}>
            {t("perps:deposit.note")}
          </Text>

          <Button type="submit" size="large" disabled={!canSubmit}>
            {isPending ? t("perps:deposit.pending") : t("perps:deposit.cta")}
          </Button>
        </Stack>
      </form>
    </FormProvider>
  )
}
