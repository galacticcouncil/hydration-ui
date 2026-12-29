import { DataTable } from "@galacticcouncil/ui/components"
import { useCallback, useState } from "react"

import { LooperClosedPositionDetailModal } from "@/modules/strategies/looper/components/Positions/LooperClosedPositionDetailModal"
import { useLooperClosedPositionsColumns } from "@/modules/strategies/looper/components/Positions/LooperClosedPositionsTable.columns"
import { LooperPositionDetailModal } from "@/modules/strategies/looper/components/Positions/LooperPositionDetailModal"
import { SPositionsTable } from "@/modules/strategies/looper/components/Positions/LooperPositionsTable.styled"
import { useLooperPositionWrites } from "@/modules/strategies/looper/hooks/useLooperPositionWrites"
import { type LooperExitRow } from "@/modules/strategies/looper/utils/positions"

type LooperClosedPositionsTableProps = {
  rows: LooperExitRow[]
}

const getRowId = ({ position }: LooperExitRow) => position.address

export const LooperClosedPositionsTable: React.FC<
  LooperClosedPositionsTableProps
> = ({ rows }) => {
  const writes = useLooperPositionWrites()
  const [detailId, setDetailId] = useState<string | null>(null)
  const openDetail = useCallback(
    (row: LooperExitRow) => setDetailId(getRowId(row)),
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
      {detailRow &&
        ("openRow" in detailRow ? (
          <LooperPositionDetailModal
            row={detailRow.openRow}
            writes={writes}
            onClose={() => setDetailId(null)}
          />
        ) : (
          <LooperClosedPositionDetailModal
            row={detailRow}
            onClose={() => setDetailId(null)}
          />
        ))}
    </>
  )
}
