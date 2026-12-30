import { Amount } from "@galacticcouncil/ui/components"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type PortfolioLooperNetValueProps = {
  readonly row: LooperPositionRow
  readonly label?: string
}

export const PortfolioLooperNetValue: FC<PortfolioLooperNetValueProps> = ({
  row: { nav, navUsd, collateral },
  label,
}) => {
  const { t } = useTranslation("common")

  return (
    <Amount
      label={label}
      value={t("currency", { value: nav, symbol: collateral.symbol })}
      displayValue={
        navUsd === null ? t("notAvailable") : t("currency", { value: navUsd })
      }
    />
  )
}
