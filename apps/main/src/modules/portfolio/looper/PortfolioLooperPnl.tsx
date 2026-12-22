import { Skeleton, Stack, Text } from "@galacticcouncil/ui/components"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { BreakdownValue } from "@/modules/strategies/looper/components/Shared/BreakdownValue"
import { LooperPnlBreakdown } from "@/modules/strategies/looper/components/Shared/LooperPnlBreakdown"
import { useFormatPnl } from "@/modules/strategies/looper/hooks/useFormatPnl"
import { pnlColor } from "@/modules/strategies/looper/utils/pnl"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type PortfolioLooperPnlProps = {
  readonly row: LooperPositionRow
  readonly align?: "flex-start" | "flex-end"
}

export const PortfolioLooperPnl: FC<PortfolioLooperPnlProps> = ({
  row,
  align = "flex-start",
}) => {
  const { pnl, isPnlLoading } = row
  const { t } = useTranslation("common")
  const formatPnl = useFormatPnl()

  return (
    <Stack gap="xs" align={align}>
      <Text fs="p4" fw={500} lh={1} color={pnl ? pnlColor(pnl.usd) : undefined}>
        {isPnlLoading ? (
          <Skeleton width="4em" height="1em" />
        ) : (
          <BreakdownValue
            breakdown={pnl && <LooperPnlBreakdown row={row} pnl={pnl} />}
          >
            {pnl ? formatPnl(pnl.usd, "usd", pnl.isApprox) : t("notAvailable")}
          </BreakdownValue>
        )}
      </Text>
      {pnl && (
        <Text fs="p6" lh={1} color={pnlColor(pnl.percent)}>
          {formatPnl(pnl.percent, "percent", pnl.isApprox)}
        </Text>
      )}
    </Stack>
  )
}
