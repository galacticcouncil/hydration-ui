import { CryptoBear, CryptoBull } from "@galacticcouncil/ui/assets/icons"
import { Flex, Icon, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"

import { type TradeSide } from "@/modules/strategies/multiply/config/pairs"

const ICONS = { long: CryptoBull, short: CryptoBear }

export const LoopGroupIcon: React.FC<{ name: TradeSide }> = ({ name }) => (
  <Icon component={ICONS[name]} />
)

/** A modal title led by its group's icon, styled as ModalHeader's own. */
export const LoopGroupTitle: React.FC<{ name: TradeSide; title: string }> = ({
  name,
  title,
}) => (
  <Flex align="center" gap="s" pr={40}>
    <LoopGroupIcon name={name} />
    <Text fs="h7" fw={500} font="primary" color={getToken("text.high")}>
      {title}
    </Text>
  </Flex>
)
