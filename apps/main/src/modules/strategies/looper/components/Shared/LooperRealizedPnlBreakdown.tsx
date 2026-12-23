import { useTranslation } from "react-i18next"

import { PnlBreakdownList } from "@/modules/strategies/looper/components/Shared/PnlBreakdownList"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type LooperRealizedPnlBreakdownProps = {
  realized: NonNullable<LooperPositionRow["realized"]>
}

export const LooperRealizedPnlBreakdown: React.FC<
  LooperRealizedPnlBreakdownProps
> = ({ realized }) => {
  const { t } = useTranslation(["strategies", "common"])

  return (
    <PnlBreakdownList
      rows={[
        {
          key: "withdrawn",
          label: t("looper.realizedBreakdown.withdrawn"),
          value: t("common:currency", { value: realized.withdrawn }),
        },
        {
          key: "cost",
          label: t("looper.realizedBreakdown.cost"),
          value: t("common:currency", { value: -realized.cost }),
        },
      ]}
      totalLabel={t("looper.positions.realizedPnl")}
      total={{ usd: realized.pnl }}
      notes={[t("looper.positions.realizedPnlTooltip")]}
    />
  )
}
