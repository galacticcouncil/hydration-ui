import {
  Flex,
  Skeleton,
  Summary,
  SummaryRowDisplayValue,
  SummaryRowLabel,
  SummaryRowValue,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import Big from "big.js"
import { FC } from "react"
import { useFormContext } from "react-hook-form"
import { Trans, useTranslation } from "react-i18next"

import { useDisplayAssetPrice } from "@/components/AssetPrice"
import { getTimeFrameMillis } from "@/components/TimeFrame/TimeFrame.utils"
import { SwapSummaryRow } from "@/modules/trade/swap/components/SwapSummaryRow"
import { useXcTwapPayoutFee } from "@/modules/trade/swap/sections/XcTwap/hooks/useXcTwapPayoutFee"
import { XcTwapFormValues } from "@/modules/trade/swap/sections/XcTwap/XcTwap.form"
import { useXcTwap } from "@/modules/trade/swap/sections/XcTwap/XcTwapProvider"
import { SwapSectionSeparator } from "@/modules/trade/swap/SwapPage.styled"
import { toDecimal } from "@/utils/formatting"

/** What the Intent TWAP schedules; sits above the submit. */
export const XcTwapSummary: FC = () => {
  const { t } = useTranslation(["common", "trade"])
  const { watch } = useFormContext<XcTwapFormValues>()
  const { estimate, isEstimateLoading } = useXcTwap()

  const { payoutFee, payoutFeeUsd } = useXcTwapPayoutFee()

  const [sellAsset, destChain, buyAsset, durationTimeFrame] = watch([
    "sellAsset",
    "destChain",
    "buyAsset",
    "duration",
  ])

  const tranches = estimate?.tranches ?? 0
  const amountInPerTrade =
    estimate && sellAsset
      ? toDecimal(estimate.amountInPerTrade, sellAsset.decimals)
      : "0"
  const [amountInPerTradeDisplay, { isValid: isSellPriceValid }] =
    useDisplayAssetPrice(sellAsset?.id ?? "", amountInPerTrade)

  if (!sellAsset || !destChain || !buyAsset) return null
  if (!estimate && !isEstimateLoading) return null

  const isLoading = !estimate || isEstimateLoading
  const duration = getTimeFrameMillis(durationTimeFrame)
  // The first order runs right away, so the last one is an interval early
  const endDate = new Date(
    Date.now() + duration - (tranches > 0 ? duration / tranches : 0),
  )

  return (
    <div>
      <Flex direction="column" gap="base" py="l">
        <SummaryRowLabel>{t("summary")}</SummaryRowLabel>
        <Text fw={500} fs="p4" lh={1.4} color={getToken("text.high")}>
          {isLoading ? (
            <Skeleton count={2} />
          ) : (
            <Trans
              t={t}
              i18nKey="trade:dca.summary.limitedBudget.description"
              context={isSellPriceValid ? "withPrice" : undefined}
              values={{
                sellAmount: t("currency", {
                  value: amountInPerTrade,
                  symbol: sellAsset.symbol,
                }),
                sellAmountDisplay: amountInPerTradeDisplay,
                buySymbol: buyAsset.symbol,
                frequency: t("interval", { value: duration / tranches }),
                duration: t("interval", { value: duration }),
              }}
            >
              <Text
                fw={600}
                as="span"
                color={getToken("text.tint.secondary")}
              />
            </Trans>
          )}
        </Text>
      </Flex>
      <SwapSectionSeparator mt="s" />
      <Summary separator={<SwapSectionSeparator />}>
        {Big(payoutFee).gt(0) && (
          <SwapSummaryRow
            label={t("trade:xc.twap.payout.label")}
            content={
              <Flex gap="s" align="center">
                <SummaryRowDisplayValue>
                  {t("trade:xc.twap.payout.fees", {
                    fee:
                      payoutFeeUsd !== null
                        ? t("currency", { value: payoutFeeUsd })
                        : t("currency", {
                            value: payoutFee,
                            symbol: buyAsset.symbol,
                          }),
                  })}
                </SummaryRowDisplayValue>
                <SummaryRowValue>
                  {t("trade:xc.twap.payout.everyOrder")}
                </SummaryRowValue>
              </Flex>
            }
          />
        )}
        {!isNaN(endDate.valueOf()) && (
          <SwapSummaryRow
            label={t("trade:dca.summary.scheduleEnd")}
            loading={isLoading}
            content={t("date.datetime.short", { value: endDate })}
          />
        )}
      </Summary>
    </div>
  )
}
