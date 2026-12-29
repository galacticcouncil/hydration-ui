import { ValueStats, ValueStatsValue } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { SSummary } from "@/modules/strategies/looper/components/Positions/LooperPositionsSummary.styled"
import { BreakdownValue } from "@/modules/strategies/looper/components/Shared/BreakdownValue"
import { PnlBreakdownList } from "@/modules/strategies/looper/components/Shared/PnlBreakdownList"
import { useFormatPnl } from "@/modules/strategies/looper/hooks/useFormatPnl"
import { pnlColor } from "@/modules/strategies/looper/utils/pnl"
import {
  type ClosedLooperPositionRow,
  type LooperPositionsSummaryFigures,
} from "@/modules/strategies/looper/utils/positions"
import { sumPnl, toPnlSum } from "@/modules/strategies/looper/utils/totalPnl"

type LooperClosedPositionsSummaryProps = {
  rows: ClosedLooperPositionRow[]
  realizedPnl: LooperPositionsSummaryFigures["realizedPnl"]
}

export const LooperClosedPositionsSummary: React.FC<
  LooperClosedPositionsSummaryProps
> = ({ rows, realizedPnl }) => {
  const { t } = useTranslation(["strategies", "common"])
  const formatPnl = useFormatPnl()
  const sumResults = (part: "deposited" | "paid") =>
    sumPnl(
      rows.map(({ result, isLoading }) =>
        toPnlSum(result && result[part].usd, { isLoading }),
      ),
    )
  const amounts = [
    { label: t("looper.positions.deposited"), sum: sumResults("deposited") },
    { label: t("looper.closed.payout"), sum: sumResults("paid") },
  ]
  const { closed, withdrawals, rewards } = realizedPnl.parts
  const parts = [
    { key: "closed", label: t("looper.positions.tab.closed"), sum: closed },
    {
      key: "withdrawals",
      label: t("looper.realizedPnl.withdrawals"),
      sum: withdrawals,
    },
    { key: "rewards", label: t("looper.realizedPnl.rewards"), sum: rewards },
  ]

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
            isLoading={realizedPnl.isLoading}
            customValue={
              <ValueStatsValue
                size="small"
                sx={{ color: pnlColor(realizedPnl.usd ?? 0) }}
              >
                <BreakdownValue
                  font="primary"
                  side="bottom"
                  breakdown={
                    <PnlBreakdownList
                      rows={parts
                        .filter(({ sum }) => sum.usd !== 0)
                        .map(({ key, label, sum: { usd } }) => ({
                          key,
                          label,
                          value:
                            usd === null
                              ? t("common:notAvailable")
                              : formatPnl(usd, "usd"),
                          color: pnlColor(usd ?? 0),
                        }))}
                      totalLabel={t("looper.positions.realizedPnl")}
                      total={{ usd: realizedPnl.usd }}
                      notes={[t("looper.realizedPnl.note")]}
                    />
                  }
                >
                  {realizedPnl.usd === null
                    ? t("common:notAvailable")
                    : formatPnl(realizedPnl.usd, "usd")}
                </BreakdownValue>
              </ValueStatsValue>
            }
          />
        </div>
      </div>
    </SSummary>
  )
}
