import { useTranslation } from "react-i18next"

import { LooperDetailStat } from "@/modules/strategies/looper/components/Shared/LooperDetailStat"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type LooperPositionLegsProps = {
  row: LooperPositionRow
}

export const LooperPositionLegs: React.FC<LooperPositionLegsProps> = ({
  row: {
    side,
    collateral,
    debt,
    collateralPriceUsd,
    debtPriceUsd,
    size,
    debtAmount,
  },
}) => {
  const { t } = useTranslation(["looper", "common"])

  const collateralStat = (
    <LooperDetailStat
      key="collateral"
      label={side === "long" ? t("trade.size") : t("open.totalCollateral")}
      value={t("common:currency", { value: size, symbol: collateral.symbol })}
      bottom={t("common:currency", { value: size * collateralPriceUsd })}
      logoId={collateral.logoId}
    />
  )
  const debtStat = (
    <LooperDetailStat
      key="debt"
      label={side === "short" ? t("trade.size") : t("trade.borrowed")}
      tooltip={
        side === "short"
          ? t("trade.short.size.tooltip", { asset: debt.symbol })
          : t("trade.borrowed.tooltip")
      }
      value={t("common:currency", { value: debtAmount, symbol: debt.symbol })}
      bottom={t("common:currency", { value: debtAmount * debtPriceUsd })}
      logoId={debt.logoId}
    />
  )

  return side === "short"
    ? [debtStat, collateralStat]
    : [collateralStat, debtStat]
}
