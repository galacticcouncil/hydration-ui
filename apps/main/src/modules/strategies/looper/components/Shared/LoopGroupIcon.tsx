import { CryptoBear, CryptoBull } from "@galacticcouncil/ui/assets/icons"
import { Icon } from "@galacticcouncil/ui/components"

import { type TradeSide } from "@/modules/strategies/looper/config/pairs"

const ICONS = { long: CryptoBull, short: CryptoBear }

type LoopGroupIconProps = {
  name: TradeSide
}

export const LoopGroupIcon: React.FC<LoopGroupIconProps> = ({ name }) => (
  <Icon component={ICONS[name]} />
)
