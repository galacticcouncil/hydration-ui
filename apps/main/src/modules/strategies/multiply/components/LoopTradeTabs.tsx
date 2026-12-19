import {
  ToggleGroup,
  ToggleGroupIcon,
  ToggleGroupItem,
} from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { LoopGroupIcon } from "@/modules/strategies/multiply/components/LoopGroupIcon"
import { type TradeSide } from "@/modules/strategies/multiply/config/pairs"

const YIELD = "yield"

type LoopTradeTabsProps = {
  /** undefined on the yield loop */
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
      // empty when the selected tab is clicked again
      onValueChange={(value) =>
        value && onChange(value === YIELD ? undefined : value)
      }
    >
      <ToggleGroupItem value={YIELD} tone="neutral" sx={{ px: "s" }}>
        {t("multiply.trade.yieldLoop")}
      </ToggleGroupItem>
      <ToggleGroupItem value="long" tone="success" sx={{ px: "s", gap: "s" }}>
        <ToggleGroupIcon>
          <LoopGroupIcon name="long" />
        </ToggleGroupIcon>
        {t("multiply.group.long")}
      </ToggleGroupItem>
      <ToggleGroupItem value="short" tone="danger" sx={{ px: "s", gap: "s" }}>
        <ToggleGroupIcon>
          <LoopGroupIcon name="short" />
        </ToggleGroupIcon>
        {t("multiply.group.short")}
      </ToggleGroupItem>
    </ToggleGroup>
  )
}
