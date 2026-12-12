import { CryptoBear, CryptoBull } from "@galacticcouncil/ui/assets/icons"
import { Flex, Icon, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"

import { type LoopGroup } from "@/modules/strategies/multiply/config/pairs"

type GroupName = NonNullable<LoopGroup["name"]>

const ICONS = { cryptoBull: CryptoBull, cryptoBear: CryptoBear }

export const LoopGroupIcon: React.FC<{ name: GroupName }> = ({ name }) => (
  <Icon component={ICONS[name]} />
)

/** A modal title led by its group's icon, styled as ModalHeader's own. */
export const LoopGroupTitle: React.FC<{ name: GroupName; title: string }> = ({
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
