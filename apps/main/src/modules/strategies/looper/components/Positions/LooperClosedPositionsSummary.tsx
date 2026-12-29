import { ValueStats, ValueStatsValue } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { SSummary } from "@/modules/strategies/looper/components/Positions/LooperPositionsSummary.styled"
import { useFormatPnl } from "@/modules/strategies/looper/hooks/useFormatPnl"
import { pnlColor } from "@/modules/strategies/looper/utils/pnl"
import { type ClosedLooperPositionRow } from "@/modules/strategies/looper/utils/positions"
import { sumPnl, toPnlSum } from "@/modules/strategies/looper/utils/totalPnl"

type LooperClosedPositionsSummaryProps = {
  rows: ClosedLooperPositionRow[]
}

export const LooperClosedPositionsSummary: React.FC<
  LooperClosedPositionsSummaryProps
> = ({ rows }) => {
  const { t } = useTranslation(["strategies", "common"])
  const formatPnl = useFormatPnl()
  const sumResults = (part: "deposited" | "paid") =>
    sumPnl(
      rows.map(({ result, isLoading }) =>
        toPnlSum(result && result[part].usd, { isLoading }),
      ),
    )
  const amounts = [
    {
      label: t("looper.positions.deposited"),
      sum: sumResults("deposited"),
    },
    { label: t("looper.closed.payout"), sum: sumResults("paid") },
  ]
  const realized = sumPnl(rows.map(({ total }) => total.parts.realized))

  return (
    <SSummary>
      <div>
        {amounts.map(({ label, sum }) => (
          <div key={label}>
            <ValueStats
              wrap
              size="small"
              label={label}
              isLoading={sum.isLoading}
              value={
                sum.usd === null
                  ? t("common:notAvailable")
                  : t("common:currency", { value: sum.usd })
              }
            />
          </div>
        ))}
        <div>
          <ValueStats
            wrap
            size="small"
            label={t("looper.positions.realizedPnl")}
            isLoading={realized.isLoading}
            customValue={
              <ValueStatsValue
                size="small"
                sx={{ color: pnlColor(realized.usd ?? 0) }}
              >
                {realized.usd === null
                  ? t("common:notAvailable")
                  : formatPnl(realized.usd, "usd")}
              </ValueStatsValue>
            }
          />
        </div>
      </div>
    </SSummary>
  )
}
