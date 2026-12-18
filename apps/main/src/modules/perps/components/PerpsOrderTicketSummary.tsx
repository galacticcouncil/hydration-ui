import { DEFAULT_MARKET_SLIPPAGE_PCT } from "@galacticcouncil/hyperliquid/config"
import {
  CollapsibleContent,
  CollapsibleRoot,
  Summary,
} from "@galacticcouncil/ui/components"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { SwapSummaryRow } from "@/modules/trade/swap/components/SwapSummaryRow"
import { SwapSectionSeparator } from "@/modules/trade/swap/SwapPage.styled"

export type PerpsOrderFees = {
  /** USDC */
  total: number
  /** Fractions of notional. */
  hyperliquidRate: number
  builderRate: number
}

type Props = {
  isSpot: boolean
  isMarket: boolean
  orderValue: number
  /** `null` when there is nothing to estimate (no size, or no liquidation). */
  liquidationPrice: number | null
  /** Unified-account and portfolio-margin users get no estimate. */
  isLiquidationUnavailable: boolean
  marginRequired: number
  fees: PerpsOrderFees
}

export const PerpsOrderTicketSummary: FC<Props> = ({
  isSpot,
  isMarket,
  orderValue,
  liquidationPrice,
  isLiquidationUnavailable,
  marginRequired,
  fees,
}) => {
  const { t } = useTranslation(["perps", "common"])

  const currencyOrNa = (value: number | null) =>
    value ? t("common:currency", { value }) : t("common:notAvailable")

  return (
    // Every estimate derives from the order value, so without one there is nothing to show.
    <CollapsibleRoot open={orderValue > 0}>
      <CollapsibleContent>
        <Summary separator={<SwapSectionSeparator />} withLeadingSeparator>
          <SwapSummaryRow
            label={t("ticket.orderValue")}
            content={currencyOrNa(orderValue)}
          />
          {!isSpot && (
            <SwapSummaryRow
              label={t("ticket.liquidation")}
              content={
                isLiquidationUnavailable
                  ? t("common:notAvailable")
                  : currencyOrNa(liquidationPrice)
              }
              tooltip={
                isLiquidationUnavailable
                  ? t("ticket.liquidation.unavailable")
                  : undefined
              }
            />
          )}
          {!isSpot && (
            <SwapSummaryRow
              label={t("ticket.marginRequired")}
              content={currencyOrNa(marginRequired)}
            />
          )}
          {isMarket && (
            <SwapSummaryRow
              label={t("ticket.slippage")}
              content={t("common:percent", {
                value: DEFAULT_MARKET_SLIPPAGE_PCT,
              })}
            />
          )}
          <SwapSummaryRow
            label={t("ticket.fees")}
            content={currencyOrNa(fees.total)}
            tooltip={t("ticket.fees.breakdown", {
              hyperliquid: fees.hyperliquidRate * 100,
              builder: fees.builderRate * 100,
            })}
          />
        </Summary>
      </CollapsibleContent>
    </CollapsibleRoot>
  )
}
