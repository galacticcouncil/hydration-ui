import { Skeleton, Stack, Text } from "@galacticcouncil/ui/components"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import {
  useFormatPnl,
  useFormatRowPnl,
} from "@/modules/strategies/looper/hooks/useFormatPnl"
import { pnlAmountColor, pnlColor } from "@/modules/strategies/looper/utils/pnl"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type PortfolioLooperPnlProps = {
  readonly row: LooperPositionRow
  readonly align?: "flex-start" | "flex-end"
}

export const PortfolioLooperPnl: FC<PortfolioLooperPnlProps> = ({
  row: { pnl, isPnlLoading },
  align = "flex-start",
}) => {
  const { t } = useTranslation("common")
  const formatPnl = useFormatPnl()
  const formatRowPnl = useFormatRowPnl()

  return (
    <Stack gap="xs" align={align}>
      <Text
        fs="p4"
        fw={500}
        lh={1}
        color={pnl ? pnlAmountColor(pnl) : undefined}
      >
        {isPnlLoading ? (
          <Skeleton width="4em" height="1em" />
        ) : (
          ((pnl && formatRowPnl(pnl)) ?? t("notAvailable"))
        )}
      </Text>
      {pnl && (
        <Text fs="p6" lh={1} color={pnlColor(pnl.percent)}>
          {formatPnl(pnl.percent, "percent")}
        </Text>
      )}
    </Stack>
  )
}
