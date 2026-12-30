import { Skeleton, Stack, Text } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { BreakdownValue } from "@/modules/strategies/looper/components/Shared/BreakdownValue"
import { useFormatPnl } from "@/modules/strategies/looper/hooks/useFormatPnl"
import { pnlColor } from "@/modules/strategies/looper/utils/pnl"
import { type LooperPnl } from "@/modules/strategies/looper/utils/positions"

type LooperPnlCellProps = {
  pnl: LooperPnl | null
  isLoading: boolean
  breakdown: React.ReactNode
}

export const LooperPnlCell: React.FC<LooperPnlCellProps> = ({
  pnl,
  isLoading,
  breakdown,
}) => {
  const { t } = useTranslation("common")
  const formatPnl = useFormatPnl()

  if (isLoading) return <Skeleton width="4em" height="1em" />

  return (
    // the tooltip's clicks bubble through its portal to the clickable row
    <Stack gap="xs" width="fit-content" onClick={(e) => e.stopPropagation()}>
      <Text fs="p4" fw={500} lh={1} color={pnl ? pnlColor(pnl.usd) : undefined}>
        <BreakdownValue breakdown={breakdown}>
          {pnl ? formatPnl(pnl.usd, "usd", pnl.isApprox) : t("notAvailable")}
        </BreakdownValue>
      </Text>
      {pnl && (
        <Text fs="p6" lh={1} color={pnlColor(pnl.percent)}>
          ({formatPnl(pnl.percent, "percent")})
        </Text>
      )}
    </Stack>
  )
}
