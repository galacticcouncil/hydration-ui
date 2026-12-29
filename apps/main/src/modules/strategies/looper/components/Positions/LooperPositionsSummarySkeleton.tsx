import { ValueStats } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { SSummary } from "@/modules/strategies/looper/components/Positions/LooperPositionsSummary.styled"

type LooperPositionsSummarySkeletonProps = {
  hasRewards: boolean
}

export const LooperPositionsSummarySkeleton: React.FC<
  LooperPositionsSummarySkeletonProps
> = ({ hasRewards }) => {
  const { t } = useTranslation("strategies")
  const labels = [
    t("looper.positions.netValue"),
    t("looper.positions.exposure"),
    t("looper.positions.unrealizedPnl"),
    ...(hasRewards ? [t("looper.rewards.title")] : []),
  ]

  return (
    <SSummary>
      <div>
        {labels.map((label) => (
          <div key={label}>
            <ValueStats wrap size="small" label={label} isLoading />
          </div>
        ))}
      </div>
    </SSummary>
  )
}
