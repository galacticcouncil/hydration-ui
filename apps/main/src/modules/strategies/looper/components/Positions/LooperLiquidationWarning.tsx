import { TriangleAlert } from "@galacticcouncil/ui/assets/icons"
import {
  ButtonTransparent,
  Flex,
  Icon,
  Tooltip,
} from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"
import { liquidationAlertColor } from "@/modules/strategies/looper/utils/trade"

type LooperLiquidationWarningProps = {
  row: Pick<LooperPositionRow, "liquidationPrice" | "liquidationAlert">
  className?: string
}

export const LooperLiquidationWarning: React.FC<
  LooperLiquidationWarningProps
> = ({ row: { liquidationPrice, liquidationAlert }, className }) => {
  const { t } = useTranslation("strategies")

  if (!liquidationAlert) return null

  const text = t("looper.trade.closeToLiquidation", { price: liquidationPrice })

  return (
    <Flex className={className} onClick={(e) => e.stopPropagation()}>
      <Tooltip text={text} asChild>
        <ButtonTransparent aria-label={text}>
          <Icon
            size="s"
            component={TriangleAlert}
            color={liquidationAlertColor(liquidationAlert)}
          />
        </ButtonTransparent>
      </Tooltip>
    </Flex>
  )
}
