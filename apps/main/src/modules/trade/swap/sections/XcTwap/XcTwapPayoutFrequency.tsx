import { ChevronDown, ChevronUp } from "@galacticcouncil/ui/assets/icons"
import {
  CollapsibleContent,
  Flex,
  Icon,
  Stack,
  SummaryRowDisplayValue,
  SummaryRowValue,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { TWAP_TERMS_GRACE_S, XcIntentsTrade } from "@galacticcouncil/xc-intents"
import Big from "big.js"
import { secondsToMilliseconds } from "date-fns"
import { FC, useState } from "react"
import { useFormContext } from "react-hook-form"
import { useTranslation } from "react-i18next"

import {
  SRpcRadio,
  SRpcRadioThumb,
} from "@/components/DataProviderSelect/components/rpc/RpcListItem.styled"
import { XcAsset } from "@/modules/trade/swap/sections/XcSwap/types"
import { useXcTwapPayoutFee } from "@/modules/trade/swap/sections/XcTwap/hooks/useXcTwapPayoutFee"
import {
  getPayoutOptions,
  getSelectedPayout,
  XcPayoutOption,
} from "@/modules/trade/swap/sections/XcTwap/utils/payout"
import { XcTwapFormValues } from "@/modules/trade/swap/sections/XcTwap/XcTwap.form"
import {
  SPayoutFrequency,
  SPayoutFrequencyHeader,
  SPayoutOption,
} from "@/modules/trade/swap/sections/XcTwap/XcTwapPayoutFrequency.styled"
import { SwapSectionSeparator } from "@/modules/trade/swap/SwapPage.styled"
import { toDecimal } from "@/utils/formatting"

type Props = {
  readonly estimate: XcIntentsTrade
  readonly buyAsset: XcAsset
  readonly chain: string
  /** Milliseconds between orders */
  readonly orderInterval: number
}

/** Collapsible choice of how often the bought asset is paid out. */
export const XcTwapPayoutFrequency: FC<Props> = ({
  estimate,
  buyAsset,
  chain,
  orderInterval,
}) => {
  const { t } = useTranslation(["common", "trade"])
  const { watch, setValue } = useFormContext<XcTwapFormValues>()
  const [isOpen, setIsOpen] = useState(false)
  const { spotPrice } = useXcTwapPayoutFee()

  const options = getPayoutOptions(estimate)
  const selected = getSelectedPayout(estimate, watch("payoutEvery"))

  // USD when Kraken has a price, else in the bought coin
  const formatFee = ({ payouts }: XcPayoutOption) => {
    const amount = toDecimal(
      BigInt(payouts) * estimate.fees.payout,
      buyAsset.decimals,
    )

    return spotPrice
      ? t("currency", { value: Big(amount).times(spotPrice).toString() })
      : t("currency", { value: amount, symbol: buyAsset.symbol })
  }

  const formatOption = ({ choice, everyNOrders, payouts }: XcPayoutOption) => {
    if (choice === "order") return t("trade:xc.twap.payout.everyOrder")
    if (payouts === 1) return t("trade:xc.twap.payout.atEnd")

    return t("trade:xc.twap.payout.everyNOrders", { value: everyNOrders })
  }

  return (
    <SPayoutFrequency open={isOpen} onOpenChange={setIsOpen}>
      <SPayoutFrequencyHeader
        label={t("trade:xc.twap.payout.label")}
        onClick={(e) => {
          e.preventDefault()
          setIsOpen(!isOpen)
        }}
        content={
          <Flex gap="s" align="center">
            <SummaryRowDisplayValue>
              {t("trade:xc.twap.payout.fees", { fee: formatFee(selected) })}
            </SummaryRowDisplayValue>
            <SummaryRowValue color={getToken("text.tint.secondary")}>
              {formatOption(selected)}
            </SummaryRowValue>
            <Icon
              component={isOpen ? ChevronUp : ChevronDown}
              size="m"
              mr="-s"
              color={getToken("icons.onContainer")}
            />
          </Flex>
        }
      />
      <CollapsibleContent>
        <Stack
          role="radiogroup"
          aria-label={t("trade:xc.twap.payout.label")}
          separated
          withLeadingSeparator
          separator={<SwapSectionSeparator />}
        >
          {options.map((option) => {
            const isSelected = option.choice === selected.choice

            return (
              <SPayoutOption
                key={option.choice}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => setValue("payoutEvery", option.choice)}
              >
                <Flex gap="base" align="center">
                  <SRpcRadio>{isSelected && <SRpcRadioThumb />}</SRpcRadio>
                  <Flex gap="base" align="baseline">
                    <Text fs="p4" color={getToken("text.high")}>
                      {formatOption(option)}
                    </Text>
                    <Text fs="p6" color={getToken("text.low")}>
                      {t("trade:xc.twap.payout.count", {
                        count: option.payouts,
                      })}
                    </Text>
                  </Flex>
                </Flex>
                <Text fs="p4" color={getToken("text.high")}>
                  {formatFee(option)}
                </Text>
              </SPayoutOption>
            )
          })}
          <Text
            fs="p5"
            lh={1.3}
            color={getToken("text.medium")}
            py="base"
            px="var(--swap-section-padding-inline)"
            mx="var(--swap-section-inset-inline)"
          >
            {t("trade:xc.twap.payout.helper", {
              symbol: buyAsset.symbol,
              chain,
              // The terms' deadline, counted from the last order
              delay: secondsToMilliseconds(TWAP_TERMS_GRACE_S) + orderInterval,
            })}
          </Text>
        </Stack>
      </CollapsibleContent>
    </SPayoutFrequency>
  )
}
