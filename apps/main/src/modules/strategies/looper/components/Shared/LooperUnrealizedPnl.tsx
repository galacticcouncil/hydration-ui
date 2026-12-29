import { ValueStats, ValueStatsValue } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { BreakdownValue } from "@/modules/strategies/looper/components/Shared/BreakdownValue"
import { PnlBreakdownList } from "@/modules/strategies/looper/components/Shared/PnlBreakdownList"
import { LOOPER_PAIRS } from "@/modules/strategies/looper/config/pairs"
import { useFormatPnl } from "@/modules/strategies/looper/hooks/useFormatPnl"
import { pnlColor } from "@/modules/strategies/looper/utils/pnl"
import { type PnlSum } from "@/modules/strategies/looper/utils/totalPnl"

type LooperUnrealizedPnlProps = {
  pnl: PnlSum
  percent: number | null
}

export const LooperUnrealizedPnl: React.FC<LooperUnrealizedPnlProps> = ({
  pnl,
  percent,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const display = useResolveAssetDisplay()
  const formatPnl = useFormatPnl()
  const { usd, isApprox, isLoading } = pnl
  const label = t("looper.positions.unrealizedPnl")

  return (
    <ValueStats
      wrap
      size="small"
      label={label}
      isLoading={isLoading}
      customValue={
        <ValueStatsValue size="small" sx={{ color: pnlColor(usd ?? 0) }}>
          <BreakdownValue
            font="primary"
            side="bottom"
            breakdown={
              <PnlBreakdownList
                rows={[]}
                totalLabel={label}
                total={{ usd, isApprox, percent: percent ?? undefined }}
                notes={[
                  t("looper.positions.unrealizedPnlTooltip", {
                    symbol: display(LOOPER_PAIRS[0].feeAssetId).symbol,
                  }),
                  ...(isApprox ? [t("looper.positions.pnlApproxTooltip")] : []),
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
