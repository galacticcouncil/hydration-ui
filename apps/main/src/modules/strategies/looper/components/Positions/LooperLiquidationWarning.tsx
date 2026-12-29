import { TriangleAlert } from "@galacticcouncil/ui/assets/icons"
import {
  ButtonTransparent,
  Flex,
  Icon,
  Stack,
  Tooltip,
} from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"
import { liquidationAlertColor } from "@/modules/strategies/looper/utils/trade"

export type LooperLiquidationWarningProps = {
  row: Pick<
    LooperPositionRow,
    | "side"
    | "collateral"
    | "debt"
    | "tradedPriceUsd"
    | "liquidationPrice"
    | "liquidationAlert"
  >
  className?: string
}

export const LooperLiquidationWarning: React.FC<
  LooperLiquidationWarningProps
> = ({ row, className }) => {
  const {
    side,
    collateral,
    debt,
    tradedPriceUsd,
    liquidationPrice,
    liquidationAlert,
  } = row
  const { t } = useTranslation("strategies")

  if (!liquidationAlert) return null

  const warning = t("looper.trade.closeToLiquidation", {
    price: liquidationPrice,
  })
  const currentPrice = t("looper.trade.currentPrice", {
    asset: side === "short" ? debt.symbol : collateral.symbol,
    price: tradedPriceUsd,
  })

  return (
    <Flex className={className} onClick={(e) => e.stopPropagation()}>
      <Tooltip
        text={
          <Stack gap="s">
            <span>{warning}</span>
            <span>{currentPrice}</span>
          </Stack>
        }
        asChild
      >
        <ButtonTransparent aria-label={`${warning} ${currentPrice}`}>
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
