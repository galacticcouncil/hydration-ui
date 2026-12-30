import { ACTIVATION_FEE_USDC } from "@galacticcouncil/hyperliquid/config"
import {
  Alert,
  Button,
  Flex,
  Input,
  Stack,
  Summary,
  SummaryRow,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { shortenAccountAddress } from "@galacticcouncil/utils"
import Big from "big.js"
import { FC, useEffect, useState } from "react"
import { Controller, FormProvider } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { useDebounce } from "react-use"

import {
  ETHEREUM_USDC_DECIMALS,
  getHypercoreWithdrawError,
} from "@/api/hypercoreWithdraw"
import { PerpsStatRow } from "@/modules/perps/components/PerpsStatRow"
import { usePerpsWithdrawForm } from "@/modules/perps/components/PerpsWithdraw.form"
import {
  toWithdrawAmount,
  USDC_FORMAT,
  useIsWithdrawing,
  usePerpsWithdrawQuote,
  usePerpsWithdrawRoute,
  usePerpsWithdrawSubmit,
} from "@/modules/perps/components/PerpsWithdraw.utils"
import { PerpsWithdrawStatus } from "@/modules/perps/components/PerpsWithdrawStatus"
import { usePerpsWithdrawStore } from "@/modules/perps/store/usePerpsWithdrawStore"
import { scaleHuman } from "@/utils/formatting"

const QUOTE_DEBOUNCE_MS = 400
/** Hyperliquid moves USDC in micro-units. */
const AMOUNT_PATTERN = /^\d*\.?\d{0,6}$/

/** Hyperliquid USDC → USDC on Ethereum, the first leg of a withdrawal to Hydration. */
export const PerpsWithdraw: FC = () => {
  const { t } = useTranslation(["perps", "common", "trade"])
  const route = usePerpsWithdrawRoute()
  const form = usePerpsWithdrawForm(route.available)
  const withdrawal = usePerpsWithdrawStore(
    (state) => state.withdrawals[route.address.toLowerCase()],
  )
  const clearWithdrawal = usePerpsWithdrawStore((state) => state.clear)
  const submit = usePerpsWithdrawSubmit(route)
  const isWithdrawing = useIsWithdrawing(route.address)

  // An amount checked before the balances loaded keeps its max-balance error
  // until it is validated again.
  useEffect(() => {
    if (form.getValues("amount")) form.trigger("amount")
  }, [route.available, form])

  const amount = form.watch("amount")
  const isAmountValid = form.formState.isValid
  const [quotedAmount, setQuotedAmount] = useState("")
  useDebounce(
    () => setQuotedAmount(isAmountValid ? amount : ""),
    QUOTE_DEBOUNCE_MS,
    [amount, isAmountValid],
  )

  const quote = usePerpsWithdrawQuote(route, quotedAmount)
  const trade = quotedAmount ? quote.data : undefined
  const quoteError = quote.isError
    ? getHypercoreWithdrawError(quote.error)
    : null

  if (!route.address) return null

  if (withdrawal) {
    return (
      <PerpsWithdrawStatus
        withdrawal={withdrawal}
        onDone={() => {
          form.reset()
          clearWithdrawal(route.address)
        }}
      />
    )
  }

  const received = trade
    ? scaleHuman(trade.amountOut, ETHEREUM_USDC_DECIMALS)
    : "0"
  const fee = trade
    ? Big(toWithdrawAmount(quotedAmount))
        .minus(received)
        .plus(ACTIVATION_FEE_USDC)
        .toString()
    : "0"

  const canSubmit =
    !!trade &&
    isAmountValid &&
    quotedAmount === amount &&
    !quote.isFetching &&
    !isWithdrawing

  return (
    <FormProvider {...form}>
      <form
        onSubmit={form.handleSubmit(({ amount }) =>
          submit.mutate({ amount, minAmountOut: trade?.minAmountOut ?? 0n }),
        )}
      >
        <Stack gap="m">
          <PerpsStatRow
            label={t("withdraw.available")}
            value={t("common:currency", {
              value: route.available,
              ...USDC_FORMAT,
            })}
          />

          <Controller
            control={form.control}
            name="amount"
            render={({ field, fieldState }) => (
              <Stack gap="xs">
                <Flex gap="xs" align="center">
                  <Input
                    value={field.value}
                    placeholder="0.0"
                    aria-label={t("withdraw.amount")}
                    onChange={(e) => {
                      const { value } = e.target
                      if (!AMOUNT_PATTERN.test(value)) return
                      // A lone "." is not a number to Big, which throws on it.
                      field.onChange(
                        value.startsWith(".") ? `0${value}` : value,
                      )
                    }}
                    sx={{ flex: 1 }}
                  />
                  <Button
                    type="button"
                    size="small"
                    variant="muted"
                    disabled={Big(route.available).lte(0)}
                    onClick={() =>
                      form.setValue("amount", route.available, {
                        shouldValidate: true,
                      })
                    }
                    borderRadius="base"
                  >
                    {t("withdraw.max")}
                  </Button>
                </Flex>
                {fieldState.error?.message && (
                  <Text fs="p6" color={getToken("accents.danger.secondary")}>
                    {fieldState.error.message}
                  </Text>
                )}
              </Stack>
            )}
          />

          {trade && (
            <Summary>
              <SummaryRow
                label={t("withdraw.receive")}
                content={t("common:currency", {
                  value: received,
                  ...USDC_FORMAT,
                })}
                loading={quote.isFetching}
              />
              <SummaryRow
                label={t("withdraw.minReceived")}
                tooltip={t("withdraw.minReceived.tooltip")}
                content={t("common:currency", {
                  value: scaleHuman(trade.minAmountOut, ETHEREUM_USDC_DECIMALS),
                  ...USDC_FORMAT,
                })}
              />
              <SummaryRow
                label={t("withdraw.slippage")}
                content={t("common:percent", { value: route.slippage })}
              />
              <SummaryRow
                label={t("withdraw.fee")}
                tooltip={t("withdraw.fee.tooltip", {
                  fee: ACTIVATION_FEE_USDC,
                })}
                content={t("common:currency", { value: fee, ...USDC_FORMAT })}
              />
              <SummaryRow
                label={t("withdraw.estimatedTime")}
                content={t("common:interval.short", {
                  value: trade.timeEstimate * 1000,
                })}
              />
              <SummaryRow
                label={t("withdraw.recipient")}
                content={shortenAccountAddress(route.address)}
              />
            </Summary>
          )}

          {quoteError && (
            <Alert variant="error" title={t(`withdraw.error.${quoteError}`)} />
          )}

          <Text fs="p6" color={getToken("text.medium")}>
            {t("withdraw.note")}
          </Text>

          <Button type="submit" size="large" disabled={!canSubmit}>
            {isWithdrawing ? t("withdraw.pending") : t("withdraw.cta")}
          </Button>
        </Stack>
      </form>
    </FormProvider>
  )
}
