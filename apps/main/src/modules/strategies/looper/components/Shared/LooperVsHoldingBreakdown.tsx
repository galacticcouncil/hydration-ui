import { useTranslation } from "react-i18next"

import { PnlBreakdownList } from "@/modules/strategies/looper/components/Shared/PnlBreakdownList"
import { useFormatAssetPnl } from "@/modules/strategies/looper/hooks/useFormatPnl"
import {
  assetPnlColor,
  toShownAssetPnl,
} from "@/modules/strategies/looper/utils/pnl"
import { type VsHoldingFigures } from "@/modules/strategies/looper/utils/pnlHistory"

type LooperVsHoldingBreakdownProps = {
  figures: VsHoldingFigures
  vsHolding: NonNullable<VsHoldingFigures["vsHolding"]>
  debtPriceUsd: number
}

export const LooperVsHoldingBreakdown: React.FC<
  LooperVsHoldingBreakdownProps
> = ({ figures, vsHolding, debtPriceUsd }) => {
  const { t } = useTranslation(["strategies", "common"])
  const formatAssetPnl = useFormatAssetPnl()
  const { netValue, costBasis, exit } = figures
  const { symbol } = vsHolding

  const exitPnl = {
    amount: exit ?? 0,
    symbol,
    usd: (exit ?? 0) * debtPriceUsd,
    isApprox: false,
  }

  return (
    <PnlBreakdownList
      rows={[
        ...(netValue
          ? [
              {
                key: "netValue",
                label: t("looper.positions.netValue"),
                value: t("common:currency", { value: netValue.value, symbol }),
              },
            ]
          : []),
        ...(costBasis
          ? [
              {
                key: "costBasis",
                label: t("looper.pnlHistory.costBasis"),
                value: t("common:currency", {
                  value: -costBasis.value,
                  symbol,
                }),
              },
            ]
          : []),
        ...(toShownAssetPnl(exitPnl).value
          ? [
              {
                key: "exit",
                label:
                  exitPnl.amount > 0
                    ? t("looper.withdraw.exitGain")
                    : t("looper.withdraw.exitCost"),
                value: formatAssetPnl(exitPnl),
                color: assetPnlColor(exitPnl),
              },
            ]
          : []),
      ]}
      totalLabel={t("looper.positions.vsHolding", { symbol })}
      total={vsHolding}
      notes={[
        t("looper.positions.vsHoldingTooltip", { symbol }),
        ...(vsHolding.isApprox ? [t("looper.positions.pnlApproxTooltip")] : []),
      ]}
    />
  )
}
