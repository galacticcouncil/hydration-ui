import { useBreakpoints } from "@galacticcouncil/ui/theme"
import { useTranslation } from "react-i18next"

import { StrategyBadgeType } from "@/modules/strategies/components/StrategyBadge"
import { StrategyHeader } from "@/modules/strategies/components/StrategyHeader"
import { LooperLogo } from "@/modules/strategies/looper/components/LooperLogo"
import { LooperRewardsClaim } from "@/modules/strategies/looper/components/Rewards/LooperRewardsClaim"
import { useLooperPositions } from "@/modules/strategies/looper/hooks/useLooperPositions"

export const LooperHeader: React.FC = () => {
  const { t } = useTranslation("strategies")
  const { gte } = useBreakpoints()
  const { data: positions, isLoaded } = useLooperPositions()
  const hasNoPositions = isLoaded && !positions.length

  return (
    <StrategyHeader
      logo={<LooperLogo size="large" />}
      title={t("looper.name")}
      subtitle={t("looper.subtitle")}
      actions={gte("md") && hasNoPositions && <LooperRewardsClaim />}
      badges={[StrategyBadgeType.Leverage]}
    />
  )
}
