import { Flex, Text } from "@galacticcouncil/ui/components"
import { getToken, pxToRem } from "@galacticcouncil/ui/utils"

import { LoopGroupIcon } from "@/modules/strategies/multiply/components/LoopGroupIcon"
import { type TradeSide } from "@/modules/strategies/multiply/config/pairs"

type LoopGroupTitleProps = {
  name: TradeSide
  title: string
}

/** A modal title led by its group's icon, styled as ModalHeader's own. */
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
