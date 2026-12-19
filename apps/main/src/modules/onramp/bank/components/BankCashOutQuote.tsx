import {
  Alert,
  Separator,
  Stack,
  SummaryRow,
  SummaryRowLabel,
  SummaryRowValue,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { FC, Fragment } from "react"
import { useTranslation } from "react-i18next"

import type { RampQuoteResponse } from "@/modules/onramp/bank/config/schemas"
import { getPayoutLimitView } from "@/modules/onramp/bank/utils/cashOut"
import { formatUsdcBaseUnits } from "@/modules/onramp/bank/utils/onramp"

type BankCashOutQuoteProps = {
  pricing?: Pick<RampQuoteResponse, "quote" | "payoutLimit">
  currency: "usd" | "eur"
  account?: string | null
  sourceAsset?: "HOLLAR" | "USDC"
  review?: { validUntil?: string }
}

export const BankCashOutQuote: FC<BankCashOutQuoteProps> = ({
  pricing,
  currency,
  account,
  sourceAsset = "USDC",
  review,
}) => {
  const { t } = useTranslation(["onramp"])
  const usdc = (value: string) =>
    t("bank.cashOut.quote.usdc", { amount: formatUsdcBaseUnits(value) ?? "-" })

  const rows = [
    { label: t("bank.cashOut.summary.toAccount"), value: account ?? "-" },
    review
      ? {
          label: t("bank.cashOut.review.transferMethod"),
          value: t(`bank.cashOut.review.transferMethod.${currency}`),
        }
      : {
          label: t("bank.cashOut.summary.payoutCurrency"),
          value: t(`bank.deposit.currency.${currency}`),
        },
  ]
  if (pricing) {
    const { psmFee, developerFee, floor, bankAmount } = pricing.quote
    if (review) {
      rows.push({
        label: t("bank.cashOut.review.settlement"),
        value: usdc(pricing.quote.bridgeCredited),
      })
    }
    rows.push(
      {
        label: t("bank.cashOut.quote.psmFee"),
        value:
          sourceAsset === "HOLLAR"
            ? `${formatUsdcBaseUnits(psmFee) ?? "-"} HOLLAR`
            : usdc(psmFee),
      },
      {
        label: t("bank.cashOut.quote.developerFee"),
        value: usdc(developerFee),
      },
    )
    // A USD account only: the figure Bridge reports for the bank, as the
    // server sent it (two decimals). A EUR account keeps the conversion note
    // below (rule 17); a missing figure shows no row, nothing is computed.
    if (currency === "usd" && bankAmount !== undefined)
      rows.push({
        label: t("bank.cashOut.quote.bankAmount"),
        value: t("bank.cashOut.quote.usd", { amount: bankAmount }),
      })
    if (!review) {
      rows.push({ label: t("bank.cashOut.quote.floor"), value: usdc(floor) })
    }
  }
  if (review?.validUntil) {
    rows.push({
      label: t("bank.cashOut.review.quoteDeadline"),
      value: review.validUntil,
    })
  }

  const limit = pricing ? getPayoutLimitView(pricing.payoutLimit) : null
  const notices = (
    <>
      {currency === "eur" && (
        <Alert variant="info" description={t("bank.cashOut.quote.eur")} />
      )}
      {limit?.kind === "wait" && (
        <Alert
          variant="info"
          description={
            limit.minMinutes === null
              ? t("bank.cashOut.quote.payoutWait")
              : t("bank.cashOut.quote.payoutWaitAtLeast", {
                  count: limit.minMinutes,
                })
          }
        />
      )}
    </>
  )

  if (review) {
    return (
      <>
        {(currency === "eur" || limit?.kind === "wait") && (
          <Stack gap="base" px="var(--modal-content-padding)" pb="base">
            {notices}
          </Stack>
        )}
        <Stack separated withLeadingSeparator>
          {rows.map(({ label, value }) => (
            <Stack
              key={label}
              px="var(--modal-content-padding)"
              sx={{ "& > div": { my: "s" } }}
            >
              <SummaryRow
                label={<SummaryRowLabel>{label}</SummaryRowLabel>}
                content={
                  <SummaryRowValue
                    sx={{ textAlign: "right", overflowWrap: "anywhere" }}
                  >
                    {value}
                  </SummaryRowValue>
                }
              />
            </Stack>
          ))}
        </Stack>
      </>
    )
  }

  return (
    <Stack gap="m">
      <Text font="primary" fs="p2" color={getToken("text.tint.secondary")}>
        {t("bank.cashOut.summary.overview")}
      </Text>
      <Stack
        as="dl"
        m={0}
        sx={{
          borderRadius: "xl",
          bg: getToken("surfaces.containers.dim.dimOnHigh"),
        }}
      >
        {rows.map(({ label, value }, index) => (
          <Fragment key={label}>
            {index > 0 && <Separator />}
            <Stack gap="s" px="l" py="m">
              <Text as="dt" fs="p5" color={getToken("text.medium")}>
                {label}
              </Text>
              <Text
                as="dd"
                fs="p5"
                fw={600}
                m={0}
                sx={{ overflowWrap: "anywhere" }}
              >
                {value}
              </Text>
            </Stack>
          </Fragment>
        ))}
      </Stack>
      {notices}
    </Stack>
  )
}
