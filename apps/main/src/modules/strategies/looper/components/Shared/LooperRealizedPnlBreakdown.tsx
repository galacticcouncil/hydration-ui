import { useTranslation } from "react-i18next"

import { PnlBreakdownList } from "@/modules/strategies/looper/components/Shared/PnlBreakdownList"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type LooperRealizedPnlBreakdownProps = {
  realized: NonNullable<LooperPositionRow["realized"]>
}

export const LooperRealizedPnlBreakdown: React.FC<
  LooperRealizedPnlBreakdownProps
> = ({ realized }) => {
  const { t } = useTranslation(["looper", "common"])

  return (
    <PnlBreakdownList
      rows={[
        {
          key: "withdrawn",
          label: t("realizedBreakdown.withdrawn"),
          value: t("common:currency", { value: realized.withdrawn }),
        },
        {
          key: "cost",
          label: t("realizedBreakdown.cost"),
          value: t("common:currency", { value: -realized.cost }),
        },
      ]}
      totalLabel={t("positions.realizedPnl")}
      total={{ usd: realized.pnl }}
      notes={[t("positions.realizedPnlTooltip")]}
    />
  )
}
