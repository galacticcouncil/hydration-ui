import { ArrowRight } from "@galacticcouncil/ui/assets/icons"
import { Flex, Icon, SummaryRow, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useTranslation } from "react-i18next"

import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"

type LooperTradeLimitRowProps = {
  position: LooperPosition
  // percent
  slippage: number
}

export const LooperTradeLimitRow: React.FC<LooperTradeLimitRowProps> = ({
  position,
  slippage,
}) => {
  const { t } = useTranslation(["strategies", "common"])

  return (
    <SummaryRow
      label={t("looper.tradeLimit.new")}
      content={
        <Flex gap="s" align="center">
          <Text fs="p5" fw={500} color={getToken("text.medium")}>
            {t("common:percent", { value: position.slippageBps / 100 })}
          </Text>
          <Icon component={ArrowRight} size="s" />
          <Text fs="p5" fw={500}>
            {t("common:percent", { value: slippage })}
          </Text>
        </Flex>
      }
    />
  )
}
