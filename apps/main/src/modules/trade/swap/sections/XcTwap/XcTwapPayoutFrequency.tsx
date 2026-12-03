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
import { FC, useState } from "react"
import { useFormContext } from "react-hook-form"
import { useTranslation } from "react-i18next"

import {
  SRpcRadio,
  SRpcRadioThumb,
} from "@/components/DataProviderSelect/components/rpc/RpcListItem.styled"
import { SwapSummaryRow } from "@/modules/trade/swap/components/SwapSummaryRow"
import {
  getPayoutFrequencies,
  resolvePayoutEvery,
  XcPayoutEvery,
} from "@/modules/trade/swap/sections/XcTwap/utils/payout"
import { XcTwapFormValues } from "@/modules/trade/swap/sections/XcTwap/XcTwap.form"

type Props = {
  readonly tranches: number
  /** Payout fees of the current choice, formatted */
  readonly fee: string
  readonly symbol: string
  readonly chain: string
}

/** Collapsible choice of how often the bought asset is paid out. */
export const XcTwapPayoutFrequency: FC<Props> = ({
  tranches,
  fee,
  symbol,
  chain,
}) => {
  const { t } = useTranslation(["common", "trade"])
  const { watch, setValue } = useFormContext<XcTwapFormValues>()
  const [isOpen, setIsOpen] = useState(false)

  const selected = resolvePayoutEvery(watch("payoutEvery"), tranches)

  const formatOption = (everyNOrders: XcPayoutEvery) =>
    everyNOrders === "end"
      ? t("trade:xc.twap.payout.atEnd")
      : everyNOrders === 1
        ? t("trade:xc.twap.payout.everyOrder")
        : t("percent", { value: (everyNOrders / tranches) * 100 })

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
      <CollapsibleContent sx={{ overflow: "hidden" }}>
        <Stack role="radiogroup" aria-label={t("trade:xc.twap.payout.label")}>
          {getPayoutFrequencies(tranches).map(({ everyNOrders, payouts }) => {
            const isSelected = everyNOrders === selected

            return (
              <Flex
                key={everyNOrders}
                asChild
                align="center"
                justify="space-between"
                gap="base"
                py="base"
                px="var(--swap-section-padding-inline)"
                mx="var(--swap-section-inset-inline)"
                borderRadius="l"
                bg={
                  isSelected
                    ? getToken("surfaces.containers.dim.dimOnBg")
                    : undefined
                }
                sx={{ cursor: "pointer", textAlign: "left" }}
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setValue("payoutEvery", everyNOrders)}
                >
                  <Flex gap="base" align="center">
                    <SRpcRadio>{isSelected && <SRpcRadioThumb />}</SRpcRadio>
                    <Text fs="p4" color={getToken("text.high")}>
                      {formatOption(everyNOrders)}
                    </Text>
                  </Flex>
                  <Text fs="p4" color={getToken("text.low")}>
                    {t("trade:xc.twap.payout.count", { count: payouts })}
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
