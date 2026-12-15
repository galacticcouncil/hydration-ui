import { Flex, Text } from "@galacticcouncil/ui/components"
import { useBreakpoints } from "@galacticcouncil/ui/theme"
import { getToken } from "@galacticcouncil/ui/utils"
import { useTranslation } from "react-i18next"

import {
  StrategyBadge,
  StrategyBadgeType,
} from "@/modules/strategies/components/StrategyBadge"
import { MultiplyLogo } from "@/modules/strategies/multiply/components/MultiplyLogo"
import { MultiplyRewardsClaim } from "@/modules/strategies/multiply/components/MultiplyRewardsClaim"
import { useMultiplyPositions } from "@/modules/strategies/multiply/hooks/useMultiplyPositions"

export const MultiplyHeader: React.FC = () => {
  const { t } = useTranslation("strategies")
  const { gte } = useBreakpoints()
  const { data: positions } = useMultiplyPositions()
  const hasOpenPositions = !!positions?.length

  return (
    <Flex justify="space-between" align="center" gap="s" wrap>
      <Flex align="center" gap="base">
        <MultiplyLogo size="large" />
        <Flex direction="column" gap="xs">
          <Text
            font="primary"
            fs="h6"
            lh={1}
            fw={600}
            color={getToken("text.high")}
          >
            {t("multiply.name")}
          </Text>
          <Text fs="p5" lh={1} color={getToken("text.medium")}>
            {t("multiply.subtitle")}
          </Text>
        </Flex>
      </Flex>
      <Flex align="center" gap="l">
        {gte("md") && !hasOpenPositions && <MultiplyRewardsClaim />}
        <StrategyBadge type={StrategyBadgeType.Leverage} />
      </Flex>
    </Flex>
  )
}
