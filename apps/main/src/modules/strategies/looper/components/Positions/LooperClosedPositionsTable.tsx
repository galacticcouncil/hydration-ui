import { DataTable } from "@galacticcouncil/ui/components"
import { useCallback, useState } from "react"

import { LooperClosedPositionDetailModal } from "@/modules/strategies/looper/components/Positions/LooperClosedPositionDetailModal"
import { useLooperClosedPositionsColumns } from "@/modules/strategies/looper/components/Positions/LooperClosedPositionsTable.columns"
import { SPositionsTable } from "@/modules/strategies/looper/components/Positions/LooperPositionsTable.styled"
import { type ClosedLooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type LooperClosedPositionsTableProps = {
  rows: ClosedLooperPositionRow[]
}

const getRowId = ({ position }: ClosedLooperPositionRow) => position.address

export const LooperClosedPositionsTable: React.FC<
  LooperClosedPositionsTableProps
> = ({ rows }) => {
  const [detailId, setDetailId] = useState<string | null>(null)
  const openDetail = useCallback(
    (row: ClosedLooperPositionRow) => setDetailId(getRowId(row)),
    [],
  )
  const columns = useLooperClosedPositionsColumns(openDetail)
  const detailRow = rows.find((row) => getRowId(row) === detailId)

  return (
    <>
      <SPositionsTable>
        <DataTable
          variant="cards"
          size="small"
          data={rows}
          columns={columns}
          getRowId={getRowId}
          onRowClick={openDetail}
        />
      </SPositionsTable>
      {detailRow && (
        <LooperClosedPositionDetailModal
          row={detailRow}
          onClose={() => setDetailId(null)}
        />
      )}
    </>
  )
}
