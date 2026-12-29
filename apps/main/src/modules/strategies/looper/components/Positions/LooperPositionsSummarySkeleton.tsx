import { ValueStats } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { SSummary } from "@/modules/strategies/looper/components/Positions/LooperPositionsSummary.styled"

type LooperPositionsSummarySkeletonProps = {
  hasRewards: boolean
}

export const LooperPositionsSummarySkeleton: React.FC<
  LooperPositionsSummarySkeletonProps
> = ({ hasRewards }) => {
  const { t } = useTranslation("looper")
  const labels = [
    t("positions.netValue"),
    t("positions.exposure"),
    t("positions.unrealizedPnl"),
    ...(hasRewards ? [t("rewards.title")] : []),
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
