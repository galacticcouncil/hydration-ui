import { Paper } from "@galacticcouncil/ui/components"

import { AppSkeleton } from "@/modules/layout/components/LayoutSkeleton"
import { LooperActivity } from "@/modules/strategies/looper/components/Positions/LooperActivity"
import { LooperClosedPnlHistory } from "@/modules/strategies/looper/components/Positions/LooperClosedPnlHistory"
import { LooperClosedPositionDetails } from "@/modules/strategies/looper/components/Positions/LooperClosedPositionDetails"
import { LooperPositionLayout } from "@/modules/strategies/looper/components/Positions/LooperPositionLayout"
import { LooperPositionPair } from "@/modules/strategies/looper/components/Positions/LooperPositionPair"
import { useLoopBuilder } from "@/modules/strategies/looper/hooks/useLooperPairMetrics"
import { type ClosedLooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type LooperClosedPositionContentProps = {
  row: ClosedLooperPositionRow
}

export const LooperClosedPositionContent: React.FC<
  LooperClosedPositionContentProps
> = ({ row }) => {
  const { position } = row
  const { build, isReady } = useLoopBuilder()
  const pair = build(position.pair.collateralAssetId, position.pair.debtAssetId)

  return (
    <LooperPositionLayout
      chart={<LooperClosedPnlHistory row={row} />}
      activity={<LooperActivity row={row} />}
      details={<LooperClosedPositionDetails row={row} />}
      pair={
        pair ? (
          <LooperPositionPair pair={pair} />
        ) : (
          !isReady && (
            <Paper p="l">
              <AppSkeleton />
            </Paper>
          )
        )
      }
    />
  )
}
