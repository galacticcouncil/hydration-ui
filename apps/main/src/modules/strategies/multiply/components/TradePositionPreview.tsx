import {
  Amount,
  Flex,
  Stack,
  SummaryRowLabel,
  type SummaryRowProps,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useTranslation } from "react-i18next"

import { AssetLogo } from "@/components/AssetLogo"
import { MultiplyPositionPreview } from "@/modules/strategies/multiply/components/MultiplyPositionPreview"
import { type TradeSide } from "@/modules/strategies/multiply/config/pairs"
import { getLiquidationPrice } from "@/modules/strategies/multiply/utils/trade"

type TradePositionPreviewProps = Omit<
  React.ComponentProps<typeof MultiplyPositionPreview>,
  "eModeLabel" | "rows"
> & {
  side: TradeSide
  /** what the user puts in, in the collateral */
  deposit: number
  /** the traded asset's oracle price, which liquidation goes by */
  entryPriceUsd: number
}

/** A long or short as its size and what it is against, then the loop's figures. */
export const TradePositionPreview: React.FC<TradePositionPreviewProps> = ({
  side,
  deposit,
  entryPriceUsd,
  ...props
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const { collateral, debt, projection, isLoading } = props

  const [asset, size, sizeUsd] =
    side === "long"
      ? [collateral, projection.collateral, projection.collateralUsd]
      : [debt, projection.debt, projection.debtUsd]
  // the other leg: what a long borrows, what a short holds (margin + sale proceeds)
  const [against, againstAmount] =
    side === "long"
      ? [debt, projection.debt]
      : [collateral, projection.collateral]

  const rows: SummaryRowProps[] = [
    {
      label: (
        <Stack gap="s" py="s">
          <SummaryRowLabel>{t("multiply.trade.size")}</SummaryRowLabel>
          <Flex align="center" gap="s">
            <AssetLogo id={asset.logoId} size="small" />
            <Text fs="p4" fw={500} color={getToken("text.high")}>
              {asset.symbol}
            </Text>
          </Flex>
        </Stack>
      ),
      loading: isLoading,
      content: (
        <Amount
          value={t("common:currency", {
            prefix: t("common:approx.short"),
            value: size,
            symbol: asset.symbol,
          })}
          displayValue={t("common:currency", {
            prefix: t("common:approx.short"),
            value: sizeUsd,
          })}
          sx={{ textAlign: "end" }}
        />
      ),
    },
    {
      label: t("multiply.trade.against"),
      tooltip:
        side === "short" && againstAmount > 0
          ? t("multiply.trade.short.against.tooltip", {
              margin: deposit,
              proceeds: projection.collateral - deposit,
              symbol: collateral.symbol,
              asset: debt.symbol,
            })
          : undefined,
      loading: isLoading,
      content: t("common:currency", {
        value: againstAmount,
        symbol: against.symbol,
      }),
    },
    {
      label: t("multiply.trade.entryPrice"),
      loading: isLoading,
      content: t("common:currency", { value: entryPriceUsd }),
    },
    {
      label: t("multiply.trade.liquidationPrice"),
      loading: isLoading,
      content: t("common:currency", {
        value: getLiquidationPrice(
          side,
          entryPriceUsd,
          projection.healthFactor,
        ),
      }),
    },
  ]

  return <MultiplyPositionPreview {...props} eModeLabel={null} rows={rows} />
}
