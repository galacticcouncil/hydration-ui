import { SummaryRow } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { TradeLimitEditor } from "@/modules/liquidity/components/TradeLimitRow/TradeLimitEditor"
import { liquidityLimitSchema, useTradeSettings } from "@/states/tradeSettings"

export enum TradeLimitType {
  Liquidity = "liquidity",
  Trade = "trade",
}

type TradeLimitRowProps = {
  type: TradeLimitType
  disabled?: boolean
}

export const TradeLimit = ({ type, disabled }: TradeLimitRowProps) => {
  const { t } = useTranslation(["liquidity", "trade"])
  const { update, ...tradeSettings } = useTradeSettings()

  const isLiquidity = type === TradeLimitType.Liquidity

  return (
    <TradeLimitEditor
      value={
        isLiquidity
          ? tradeSettings.liquidity.slippage
          : tradeSettings.swap.single.swapSlippage
      }
      onChange={(slippage) =>
        isLiquidity
          ? update({ ...tradeSettings, liquidity: { slippage } })
          : update({
              ...tradeSettings,
              swap: {
                ...tradeSettings.swap,
                single: { swapSlippage: slippage },
              },
            })
      }
      schema={liquidityLimitSchema}
      title={t("liquidity.tradeLimit.title")}
      helpTooltip={
        isLiquidity
          ? undefined
          : t("trade:swap.settings.modal.single.slippage.help")
      }
      description={
        isLiquidity ? t("liquidity.tradeLimit.description") : undefined
      }
      disabled={disabled}
    />
  )
}

export const TradeLimitRow = ({ type }: TradeLimitRowProps) => {
  const { t } = useTranslation(["common"])

  return (
    <SummaryRow label={t("tradeLimit")} content={<TradeLimit type={type} />} />
  )
}
