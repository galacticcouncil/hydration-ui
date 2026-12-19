import { ArrowRight } from "@galacticcouncil/ui/assets/icons"
import { Flex, Icon, SummaryRow, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useTranslation } from "react-i18next"

import { type MultiplyPosition } from "@/modules/strategies/multiply/hooks/useMultiplyPositions"

type MultiplyTradeLimitRowProps = {
  position: MultiplyPosition
  // percent
  slippage: number
}

/** `current → new`; render it only while `slippage` differs from the position's. */
export const MultiplyTradeLimitRow: React.FC<MultiplyTradeLimitRowProps> = ({
  position,
  slippage,
}) => {
  const { t } = useTranslation(["strategies", "common"])

  return (
    <SummaryRow
      label={t("multiply.tradeLimit.new")}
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
