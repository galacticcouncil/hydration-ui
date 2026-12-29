import { Button, Flex } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { TabMenuBadge } from "@/components/TabMenu/TabMenuBadge"

const TABS = ["open", "closed"] as const
export type LooperPositionsTab = (typeof TABS)[number]

type LooperPositionsTabsProps = {
  tab: LooperPositionsTab
  openCount: number
  onChange: (tab: LooperPositionsTab) => void
}

export const LooperPositionsTabs: React.FC<LooperPositionsTabsProps> = ({
  tab,
  openCount,
  onChange,
}) => {
  const { t } = useTranslation("strategies")

  return (
    <Flex gap="base">
      {TABS.map((name) => (
        <Button
          key={name}
          variant={name === tab ? "secondary" : "muted"}
          size="small"
          aria-pressed={name === tab}
          disabled={name === "open" && !openCount}
          onClick={() => onChange(name)}
        >
          {t(`looper.positions.tab.${name}`)}
          {name === "open" && openCount > 0 && (
            <TabMenuBadge>{openCount}</TabMenuBadge>
          )}
        </Button>
      ))}
    </Flex>
  )
}
