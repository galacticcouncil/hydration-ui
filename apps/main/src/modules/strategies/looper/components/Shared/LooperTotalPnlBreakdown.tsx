import { useTranslation } from "react-i18next"

import { PnlBreakdownList } from "@/modules/strategies/looper/components/Shared/PnlBreakdownList"
import { useFormatPnl } from "@/modules/strategies/looper/hooks/useFormatPnl"
import { pnlColor } from "@/modules/strategies/looper/utils/pnl"
import {
  TOTAL_PARTS,
  type TotalPnl,
} from "@/modules/strategies/looper/utils/totalPnl"

type LooperTotalPnlBreakdownProps = {
  total: TotalPnl & { percent?: number }
  // what the PnL part covers: one position, or all the open ones
  pnlLabel: string
  notes?: string[]
}

export const LooperTotalPnlBreakdown: React.FC<
  LooperTotalPnlBreakdownProps
> = ({ total, pnlLabel, notes = [] }) => {
  const { t } = useTranslation(["strategies", "common"])
  const formatPnl = useFormatPnl()
  const labels = {
    pnl: pnlLabel,
    realized: t("looper.totalPnl.realized"),
    rewards: t("looper.positions.rewards"),
  }

  return (
    <PnlBreakdownList
      rows={TOTAL_PARTS.flatMap((part) => {
        const { usd, isApprox } = total.parts[part]
        if (usd === 0) return []
        return {
          key: part,
          label: labels[part],
          value:
            usd === null
              ? t("common:notAvailable")
              : formatPnl(usd, "usd", isApprox),
          color: pnlColor(usd ?? 0),
        }
      })}
      totalLabel={t("looper.positions.totalPnl")}
      total={total}
      notes={notes}
    />
  )
}
