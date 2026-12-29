import {
  Amount,
  Flex,
  Stack,
  SummaryRowLabel,
  type SummaryRowProps,
  SummaryRowValue,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { Trans, useTranslation } from "react-i18next"

import { AssetLogo } from "@/components/AssetLogo"
import { LooperPositionPreview } from "@/modules/strategies/looper/components/OpenPosition/LooperPositionPreview"
import { type TradeSide } from "@/modules/strategies/looper/config/pairs"
import {
  getLiquidationPrice,
  getPriceChange,
} from "@/modules/strategies/looper/utils/trade"

type TradePositionPreviewProps = Omit<
  React.ComponentProps<typeof LooperPositionPreview>,
  "eModeLabel" | "rows"
> & {
  side: TradeSide
  /** in the collateral */
  deposit: number
  /** oracle price, which liquidation goes by */
  entryPriceUsd: number
}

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
  const [against, againstAmount] =
    side === "long"
      ? [debt, projection.debt]
      : [collateral, projection.collateral]

  const liquidationPrice = getLiquidationPrice(
    side,
    entryPriceUsd,
    projection.healthFactor,
  )

  const rows: SummaryRowProps[] = [
    {
      label: (
        <Stack gap="s" py="s">
          <SummaryRowLabel>{t("looper.trade.size")}</SummaryRowLabel>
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
      label:
        side === "long"
          ? t("looper.trade.borrowed")
          : t("looper.open.totalCollateral"),
      tooltip:
        side === "short" && againstAmount > 0
          ? t("looper.trade.short.collateral.tooltip", {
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
      label: t("looper.trade.entryPrice"),
      loading: isLoading,
      content: t("common:currency", { value: entryPriceUsd }),
    },
    {
      label: t("looper.trade.liquidationPrice"),
      loading: isLoading,
      content:
        entryPriceUsd > 0 ? (
          <SummaryRowValue>
            <Trans
              t={t}
              i18nKey="strategies:looper.trade.liquidationPriceValue"
              values={{
                price: liquidationPrice,
                change: getPriceChange(entryPriceUsd, liquidationPrice),
              }}
            >
              <Text as="span" color={getToken("text.medium")} />
            </Trans>
          </SummaryRowValue>
        ) : (
          t("common:currency", { value: liquidationPrice })
        ),
    },
  ]

  return <LooperPositionPreview {...props} eModeLabel={null} rows={rows} />
}
