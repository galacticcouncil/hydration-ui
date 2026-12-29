import { Collapsible } from "@galacticcouncil/ui/components"

import { LooperClosedPosition } from "@/modules/strategies/looper/components/Positions/LooperClosedPosition"
import { SClosedList } from "@/modules/strategies/looper/components/Positions/LooperClosedPositions.styled"
import { type ClosedLooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type LooperClosedPositionsProps = {
  rows: ClosedLooperPositionRow[]
  trigger: React.ReactNode
}

export const LooperClosedPositions: React.FC<LooperClosedPositionsProps> = ({
  rows,
  trigger,
}) => {
  if (!rows.length) return null

  return (
    <Collapsible trigger={trigger}>
      <SClosedList>
        {rows.map((row) => (
          <LooperClosedPosition key={row.position.address} row={row} />
        ))}
      </SClosedList>
    </Collapsible>
  )
}
