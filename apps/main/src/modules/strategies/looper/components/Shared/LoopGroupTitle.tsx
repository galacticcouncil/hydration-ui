import { Flex, Text } from "@galacticcouncil/ui/components"
import { getToken, pxToRem } from "@galacticcouncil/ui/utils"

import { LoopGroupIcon } from "@/modules/strategies/looper/components/Shared/LoopGroupIcon"
import { type TradeSide } from "@/modules/strategies/looper/config/pairs"

type LoopGroupTitleProps = {
  name: TradeSide
  title: string
}

export const LoopGroupTitle: React.FC<LoopGroupTitleProps> = ({
  name,
  title,
}) => (
  <Flex align="center" gap="s" pr={pxToRem(40)}>
    <LoopGroupIcon name={name} />
    <Text fs="h7" fw={500} font="primary" color={getToken("text.high")}>
      {title}
    </Text>
  </Flex>
)
