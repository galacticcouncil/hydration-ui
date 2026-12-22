import { ValueStats } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { SSummary } from "@/modules/strategies/looper/components/Positions/LooperPositionsSummary.styled"
import { LooperRewardsClaim } from "@/modules/strategies/looper/components/Rewards/LooperRewardsClaim"
import { LooperTotalPnl } from "@/modules/strategies/looper/components/Shared/LooperTotalPnl"
import { type LooperPositionsSummaryFigures } from "@/modules/strategies/looper/utils/positions"
import { type TotalPnl } from "@/modules/strategies/looper/utils/totalPnl"

type LooperPositionsSummaryProps = Pick<
  LooperPositionsSummaryFigures,
  "netValueUsd" | "exposureUsd"
> & {
  // left out while the card is folded, which reads no PnL
  totalPnl?: TotalPnl
  hasRewards: boolean
}

export const LooperPositionsSummary: React.FC<LooperPositionsSummaryProps> = ({
  netValueUsd,
  exposureUsd,
  totalPnl,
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
        {totalPnl && (
          <div>
            <LooperTotalPnl total={totalPnl} />
          </div>
        )}
        <div>
          <ValueStats
            wrap
            size="small"
            label={t("looper.positions.exposure")}
            value={t("common:currency", { value: exposureUsd })}
          />
        </div>
        {hasRewards && <LooperRewardsClaim variant="stat" />}
      </div>
    </SSummary>
  )
}
