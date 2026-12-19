import { ValueStats } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { SSummary } from "@/modules/strategies/multiply/components/MultiplyPositionsSummary.styled"

type MultiplyPositionsSummarySkeletonProps = {
  hasRewards: boolean
}

export const MultiplyPositionsSummarySkeleton: React.FC<
  MultiplyPositionsSummarySkeletonProps
> = ({ hasRewards }) => {
  const { t } = useTranslation("strategies")
  const labels = [
    t("multiply.positions.netValue"),
    t("multiply.positions.exposure"),
    ...(hasRewards ? [t("multiply.rewards.title")] : []),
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
