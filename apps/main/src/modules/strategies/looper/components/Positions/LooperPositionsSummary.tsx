import { ValueStats } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { SSummary } from "@/modules/strategies/looper/components/Positions/LooperPositionsSummary.styled"
import { LooperRewardsClaim } from "@/modules/strategies/looper/components/Rewards/LooperRewardsClaim"
import { LooperTotalPnl } from "@/modules/strategies/looper/components/Shared/LooperTotalPnl"
import { type LooperPositionsSummaryFigures } from "@/modules/strategies/looper/utils/positions"
import { type TotalPnl } from "@/modules/strategies/looper/utils/totalPnl"

type LooperPositionsSummaryProps = Pick<
  LooperPositionsSummaryFigures,
  "netValueUsd" | "exposureUsd" | "totalPnlPercent"
> & {
  totalPnl?: TotalPnl
  hasRewards: boolean
}

export const LooperPositionsSummary: React.FC<LooperPositionsSummaryProps> = ({
  netValueUsd,
  exposureUsd,
  totalPnl,
  totalPnlPercent,
  hasRewards,
}) => {
  const { t } = useTranslation(["strategies", "common"])

  return (
    <SSummary>
      <div>
        <div>
          <ValueStats
            wrap
            size="small"
            label={t("looper.positions.netValue")}
            value={t("common:currency", { value: netValueUsd })}
          />
        </div>
        <div>
          <ValueStats
            wrap
            size="small"
            label={t("looper.positions.loopedValue")}
            value={t("common:currency", { value: exposureUsd })}
          />
        </div>
        {totalPnl && (
          <div>
            <LooperTotalPnl total={totalPnl} percent={totalPnlPercent} />
          </div>
        )}
        {hasRewards && <LooperRewardsClaim variant="stat" />}
      </div>
    </SSummary>
  )
}
