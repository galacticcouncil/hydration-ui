import { useTranslation } from "react-i18next"

import { PnlBreakdownList } from "@/modules/strategies/looper/components/Shared/PnlBreakdownList"
import {
  type LooperPositionRow,
  type PnlAmount,
} from "@/modules/strategies/looper/utils/positions"

type LooperRealizedPnlBreakdownProps = {
  realized: NonNullable<LooperPositionRow["realized"]>
}

export const LooperRealizedPnlBreakdown: React.FC<
  LooperRealizedPnlBreakdownProps
> = ({ realized }) => {
  const { t } = useTranslation(["strategies", "common"])
  const format = (amount: PnlAmount, sign = 1) =>
    amount.unit === "usd"
      ? t("common:currency", { value: sign * (amount.usd ?? 0) })
      : t("common:currency", {
          value: sign * amount.amount,
          symbol: amount.symbol,
        })

  return (
    <PnlBreakdownList
      rows={[
        {
          key: "withdrawn",
          label: t("looper.realizedBreakdown.withdrawn"),
          value: format(realized.withdrawn),
        },
        {
          key: "cost",
          label: t("looper.realizedBreakdown.cost"),
          value: format(realized.cost, -1),
        },
      ]}
      totalLabel={t("looper.positions.realizedPnl")}
      total={realized.pnl}
      notes={[t("looper.positions.realizedPnlTooltip")]}
    />
  )
}
