import { Box, Collapsible, Paper } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { LooperClosedPosition } from "@/modules/strategies/looper/components/Positions/LooperClosedPosition"
import { SClosedList } from "@/modules/strategies/looper/components/Positions/LooperClosedPositions.styled"
import { type ClosedLooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type LooperClosedPositionsProps = {
  rows: ClosedLooperPositionRow[]
  trigger?: React.ReactNode
  withDetails?: boolean
}

export const LooperClosedPositions: React.FC<LooperClosedPositionsProps> = ({
  rows,
  trigger,
  withDetails,
}) => {
  const { t } = useTranslation(["strategies", "common"])

  if (!rows.length) return null

  const list = (
    <SClosedList>
      {rows.map((row) => (
        <LooperClosedPosition
          key={row.position.address}
          row={row}
          withDetails={withDetails}
        />
      ))}
    </SClosedList>
  )

  if (trigger) return <Collapsible trigger={trigger}>{list}</Collapsible>

  return (
    <Box my="-base">
      <Collapsible
        label={t("looper.positions.closedCount", { count: rows.length })}
        actionLabel={t("common:show")}
        actionLabelWhenOpen={t("common:hide")}
      >
        <Box pb="base">
          <Paper bg="dim" shadow={false} borderRadius="m" overflow="hidden">
            {list}
          </Paper>
        </Box>
      </Collapsible>
    </Box>
  )
}
