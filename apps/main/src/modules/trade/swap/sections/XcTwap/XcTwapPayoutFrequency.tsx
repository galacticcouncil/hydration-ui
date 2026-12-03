import { ChevronDown, ChevronUp } from "@galacticcouncil/ui/assets/icons"
import {
  CollapsibleContent,
  CollapsibleRoot,
  Flex,
  Icon,
  Stack,
  SummaryRowDisplayValue,
  SummaryRowValue,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import Big from "big.js"
import { FC, useState } from "react"
import { useFormContext } from "react-hook-form"
import { useTranslation } from "react-i18next"

import { useKrakenSpotPrice } from "@/api/external/kraken"
import {
  SRpcRadio,
  SRpcRadioThumb,
} from "@/components/DataProviderSelect/components/rpc/RpcListItem.styled"
import { SwapSummaryRow } from "@/modules/trade/swap/components/SwapSummaryRow"
import {
  getPayoutFrequencies,
  resolvePayoutEvery,
  XcPayoutChoice,
} from "@/modules/trade/swap/sections/XcTwap/utils/payout"
import { XcTwapFormValues } from "@/modules/trade/swap/sections/XcTwap/XcTwap.form"
import { useXcTwap } from "@/modules/trade/swap/sections/XcTwap/XcTwapProvider"
import { SwapSectionSeparator } from "@/modules/trade/swap/SwapPage.styled"
import { toDecimal } from "@/utils/formatting"

type Props = {
  readonly tranches: number
  readonly symbol: string
  readonly chain: string
}

/** Payout fees of the current choice: what the destination chain takes per payout, 0 for NEAR */
export const useXcTwapPayoutFee = () => {
  const { watch } = useFormContext<XcTwapFormValues>()
  const { estimate, payouts } = useXcTwap()
  const [destChain, buyAsset] = watch(["destChain", "buyAsset"])

  const payoutFeeTotal = estimate ? BigInt(payouts) * estimate.fees.payout : 0n
  const payoutFee = buyAsset
    ? toDecimal(payoutFeeTotal, buyAsset.decimals)
    : "0"
  // Kraken USD price of the destination coin (BTC, ZEC, NEAR)
  const { data: spotPrice } = useKrakenSpotPrice(destChain?.platform)
  const payoutFeeUsd =
    payoutFeeTotal > 0n
      ? spotPrice
        ? Big(payoutFee).times(spotPrice).toString()
        : null
      : "0"

  return { payoutFee, payoutFeeUsd, spotPrice }
}

/** Collapsible choice of how often the bought asset is paid out. */
export const XcTwapPayoutFrequency: FC<Props> = ({
  tranches,
  symbol,
  chain,
}) => {
  const { t } = useTranslation(["common", "trade"])
  const { watch, setValue } = useFormContext<XcTwapFormValues>()
  const [isOpen, setIsOpen] = useState(false)
  const { payoutFee, payoutFeeUsd, spotPrice } = useXcTwapPayoutFee()
  const { estimate } = useXcTwap()
  const buyAsset = watch("buyAsset")
  const fee =
    payoutFeeUsd !== null
      ? t("currency", { value: payoutFeeUsd })
      : t("currency", { value: payoutFee, symbol })

  const options = getPayoutFrequencies(tranches)
  const selectedN = resolvePayoutEvery(watch("payoutEvery"), tranches)
  // a collapsed choice shows as the option it collapsed into
  const selected =
    options.find((o) => o.everyNOrders === selectedN)?.choice ?? "end"

  // what an option's payouts cost; USD when Kraken has a price, else in the bought coin
  const formatOptionFee = (payouts: number) => {
    const amount =
      estimate && buyAsset
        ? toDecimal(BigInt(payouts) * estimate.fees.payout, buyAsset.decimals)
        : "0"

    return spotPrice
      ? t("currency", { value: Big(amount).times(spotPrice).toString() })
      : t("currency", { value: amount, symbol })
  }

  const formatOption = (choice: XcPayoutChoice) =>
    choice === "end"
      ? t("trade:xc.twap.payout.atEnd")
      : choice === "order"
        ? t("trade:xc.twap.payout.everyOrder")
        : t("percent", { value: choice })

  return (
    <CollapsibleRoot open={isOpen} onOpenChange={setIsOpen}>
      <SwapSummaryRow
        label={t("trade:xc.twap.payout.label")}
        onClick={(e) => {
          e.preventDefault()
          setIsOpen(!isOpen)
        }}
        sx={{ cursor: "pointer" }}
        content={
          <Flex gap="s" align="center">
            <SummaryRowDisplayValue>
              {t("trade:xc.twap.payout.fees", { fee })}
            </SummaryRowDisplayValue>
            <SummaryRowValue color={getToken("text.tint.secondary")}>
              {formatOption(selected)}
            </SummaryRowValue>
            <Icon
              component={isOpen ? ChevronUp : ChevronDown}
              size="m"
              sx={{ mr: "-s" }}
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
          {options.map(({ choice, payouts }) => {
            const isSelected = choice === selected

            return (
              <Flex
                key={choice}
                asChild
                align="center"
                justify="space-between"
                gap="base"
                py="base"
                px="var(--swap-section-padding-inline)"
                mx="var(--swap-section-inset-inline)"
                bg={
                  isSelected
                    ? getToken("surfaces.containers.dim.dimOnBg")
                    : undefined
                }
                sx={{
                  cursor: "pointer",
                  textAlign: "left",
                  "&:hover": {
                    bg: getToken("surfaces.containers.dim.dimOnBg"),
                  },
                }}
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setValue("payoutEvery", choice)}
                >
                  <Flex gap="base" align="center">
                    <SRpcRadio>{isSelected && <SRpcRadioThumb />}</SRpcRadio>
                    <Flex gap="base" align="baseline">
                      <Text fs="p4" color={getToken("text.high")}>
                        {formatOption(choice)}
                      </Text>
                      <Text fs="p6" color={getToken("text.low")}>
                        {t("trade:xc.twap.payout.count", { count: payouts })}
                      </Text>
                    </Flex>
                  </Flex>
                  <Text fs="p4" color={getToken("text.high")}>
                    {formatOptionFee(payouts)}
                  </Text>
                </button>
              </Flex>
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
            {t("trade:xc.twap.payout.helper", { symbol, chain })}
          </Text>
        </Stack>
      </CollapsibleContent>
    </CollapsibleRoot>
  )
}
