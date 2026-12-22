import { Box, Collapsible, Paper } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { LooperClosedPosition } from "@/modules/strategies/looper/components/Positions/LooperClosedPosition"
import { SClosedList } from "@/modules/strategies/looper/components/Positions/LooperClosedPositions.styled"
import { type ClosedLooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type LooperClosedPositionsProps = {
  rows: ClosedLooperPositionRow[]
  // a page's own list header, instead of the positions card's
  trigger?: React.ReactNode
}

export const LooperClosedPositions: React.FC<LooperClosedPositionsProps> = ({
  rows,
  trigger,
}) => {
  const { t } = useTranslation(["strategies", "common"])

  if (!rows.length) return null

  const list = (
    <SClosedList>
      {rows.map((row) => (
        <LooperClosedPosition key={row.position.address} row={row} />
      ))}
    </SClosedList>
  )

  if (trigger) return <Collapsible trigger={trigger}>{list}</Collapsible>

  return (
    // takes the trigger's own padding out of the card's spacing
    <Box my="-base">
      <Collapsible
        label={t("looper.positions.closedCount", { count: rows.length })}
        actionLabel={t("common:show")}
        actionLabelWhenOpen={t("common:hide")}
      >
        <Box pb="base">
          <Paper bg="dim" shadow={false} borderRadius="m">
            {list}
          </Paper>
        </Box>
      </Collapsible>
    </Box>
  )
}
