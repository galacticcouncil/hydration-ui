import {
  ToggleGroup,
  ToggleGroupIcon,
  ToggleGroupItem,
} from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { LoopGroupIcon } from "@/modules/strategies/looper/components/Shared/LoopGroupIcon"
import { type TradeSide } from "@/modules/strategies/looper/config/pairs"

const YIELD = "yield"

type LoopTradeTabsProps = {
  side: TradeSide | undefined
  onChange: (side: TradeSide | undefined) => void
}

export const LoopTradeTabs: React.FC<LoopTradeTabsProps> = ({
  side,
  onChange,
}) => {
  const { t } = useTranslation("strategies")

  return (
    <ToggleGroup<TradeSide | typeof YIELD>
      type="single"
      fullWidth
      value={side ?? YIELD}
      // Radix passes an empty value when the selected tab is clicked again
      onValueChange={(value) =>
        value && onChange(value === YIELD ? undefined : value)
      }
    >
      <ToggleGroupItem value={YIELD} tone="neutral" sx={{ px: "s" }}>
        {t("looper.trade.yieldLoop")}
      </ToggleGroupItem>
      <ToggleGroupItem value="long" tone="success" sx={{ px: "s", gap: "s" }}>
        <ToggleGroupIcon>
          <LoopGroupIcon name="long" />
        </ToggleGroupIcon>
        {t("looper.group.long")}
      </ToggleGroupItem>
      <ToggleGroupItem value="short" tone="danger" sx={{ px: "s", gap: "s" }}>
        <ToggleGroupIcon>
          <LoopGroupIcon name="short" />
        </ToggleGroupIcon>
        {t("looper.group.short")}
      </ToggleGroupItem>
    </ToggleGroup>
  )
}
