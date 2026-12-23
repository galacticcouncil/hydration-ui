import { Flex, Text } from "@galacticcouncil/ui/components"
import { useBreakpoints } from "@galacticcouncil/ui/theme"
import { getToken } from "@galacticcouncil/ui/utils"
import { useTranslation } from "react-i18next"

import {
  StrategyBadge,
  StrategyBadgeType,
} from "@/modules/strategies/components/StrategyBadge"
import { LooperLogo } from "@/modules/strategies/looper/components/LooperLogo"
import { LooperRewardsClaim } from "@/modules/strategies/looper/components/Rewards/LooperRewardsClaim"
import { useLooperPositions } from "@/modules/strategies/looper/hooks/useLooperPositions"

export const LooperHeader: React.FC = () => {
  const { t } = useTranslation("strategies")
  const { gte } = useBreakpoints()
  const { data: positions, isLoaded } = useLooperPositions()
  const hasNoPositions = isLoaded && !positions.length

  return (
    <Flex justify="space-between" align="center" gap="s" wrap>
      <Flex align="center" gap="base">
        <LooperLogo size="large" />
        <Flex direction="column" gap="xs">
          <Text
            font="primary"
            fs="h6"
            lh={1}
            fw={600}
            color={getToken("text.high")}
          >
            {t("looper.name")}
          </Text>
          <Text fs="p5" lh={1} color={getToken("text.medium")}>
            {t("looper.subtitle")}
          </Text>
        </Flex>
      </Flex>
      <Flex align="center" gap="l">
        {gte("md") && hasNoPositions && <LooperRewardsClaim />}
        <StrategyBadge type={StrategyBadgeType.Leverage} />
      </Flex>
    </Flex>
  )
}
