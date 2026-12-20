import { ValueStats } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { SSummary } from "@/modules/strategies/looper/components/Positions/LooperPositionsSummary.styled"
import { LooperRewardsClaim } from "@/modules/strategies/looper/components/Rewards/LooperRewardsClaim"
import { type LooperPositionsSummaryFigures } from "@/modules/strategies/looper/utils/positions"

type LooperPositionsSummaryProps = Pick<
  LooperPositionsSummaryFigures,
  "netValueUsd" | "exposureUsd"
>

export const LooperPositionsSummary: React.FC<LooperPositionsSummaryProps> = ({
  netValueUsd,
  exposureUsd,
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
            label={t("looper.positions.exposure")}
            value={t("common:currency", { value: exposureUsd })}
          />
        </div>
        <LooperRewardsClaim variant="stat" />
      </div>
    </SSummary>
  )
}
