import { Flex, Stack, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useTranslation } from "react-i18next"

import { LooperLiquidationWarning } from "@/modules/strategies/looper/components/Positions/LooperLiquidationWarning"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"
import {
  getPriceChange,
  liquidationAlertColor,
} from "@/modules/strategies/looper/utils/trade"

type LooperLiquidationPriceCellProps = {
  row: Pick<
    LooperPositionRow,
    "liquidationPrice" | "tradedPriceUsd" | "liquidationAlert"
  >
}

export const LooperLiquidationPriceCell: React.FC<
  LooperLiquidationPriceCellProps
> = ({ row }) => {
  const { t } = useTranslation(["strategies", "common"])
  const { liquidationPrice, tradedPriceUsd, liquidationAlert } = row

  if (liquidationPrice === null)
    return (
      <Text fs="p4" fw={500} lh={1}>
        {t("common:notAvailable")}
      </Text>
    )

  const alertColor = liquidationAlert
    ? liquidationAlertColor(liquidationAlert)
    : undefined

  return (
    <Stack gap="xs">
      <Flex align="center" gap="s">
        <Text fs="p4" fw={500} lh={1} color={alertColor}>
          {t("common:currency", { value: liquidationPrice })}
        </Text>
        <LooperLiquidationWarning row={row} />
      </Flex>
      <Text fs="p6" lh={1} color={alertColor ?? getToken("text.medium")}>
        {t("looper.trade.fromNow", {
          change: getPriceChange(tradedPriceUsd, liquidationPrice),
        })}
      </Text>
    </Stack>
  )
}
