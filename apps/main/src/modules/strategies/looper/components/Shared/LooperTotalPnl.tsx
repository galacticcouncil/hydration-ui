import { ValueStats, ValueStatsValue } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { BreakdownValue } from "@/modules/strategies/looper/components/Shared/BreakdownValue"
import { LooperTotalPnlBreakdown } from "@/modules/strategies/looper/components/Shared/LooperTotalPnlBreakdown"
import { LOOPER_PAIRS } from "@/modules/strategies/looper/config/pairs"
import { useFormatPnl } from "@/modules/strategies/looper/hooks/useFormatPnl"
import { pnlColor } from "@/modules/strategies/looper/utils/pnl"
import { type TotalPnl } from "@/modules/strategies/looper/utils/totalPnl"

type LooperTotalPnlProps = {
  total: TotalPnl
}

/** The wallet's result over all its loops, open and closed. */
export const LooperTotalPnl: React.FC<LooperTotalPnlProps> = ({ total }) => {
  const { t } = useTranslation(["strategies", "common"])
  const display = useResolveAssetDisplay()
  const formatPnl = useFormatPnl()
  const { usd, isApprox, isLoading } = total

  return (
    <ValueStats
      wrap
      size="small"
      label={t("looper.positions.totalPnl")}
      isLoading={isLoading}
      customValue={
        <ValueStatsValue size="small" sx={{ color: pnlColor(usd ?? 0) }}>
          <BreakdownValue
            font="primary"
            // to the left, it would cover the net value
            side="bottom"
            breakdown={
              <LooperTotalPnlBreakdown
                total={total}
                pnlLabel={t("looper.totalPnl.open")}
                notes={[
                  t("looper.totalPnl.note", {
                    // every pair pays its fees in the same asset
                    symbol: display(LOOPER_PAIRS[0].feeAssetId).symbol,
                  }),
                ]}
              />
            }
          >
            {usd === null
              ? t("common:notAvailable")
              : formatPnl(usd, "usd", isApprox)}
          </BreakdownValue>
        </ValueStatsValue>
      }
    />
  )
}
