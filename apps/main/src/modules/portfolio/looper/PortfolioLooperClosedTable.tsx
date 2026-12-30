import { DataTable, TableContainer } from "@galacticcouncil/ui/components"
import { useBreakpoints } from "@galacticcouncil/ui/theme"
import { FC, useCallback, useState } from "react"

import { usePortfolioLooperClosedColumns } from "@/modules/portfolio/looper/PortfolioLooperClosedTable.columns"
import { SPortfolioTableWrapper } from "@/modules/portfolio/overview/PortfolioOverview.styled"
import { LooperClosedPositionDetailModal } from "@/modules/strategies/looper/components/Positions/LooperClosedPositionDetailModal"
import { type ClosedLooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type PortfolioLooperClosedTableProps = {
  readonly rows: ClosedLooperPositionRow[]
}

const getRowId = ({ position }: ClosedLooperPositionRow) => position.address

export const PortfolioLooperClosedTable: FC<
  PortfolioLooperClosedTableProps
> = ({ rows }) => {
  const { isMobile } = useBreakpoints()
  const [detailId, setDetailId] = useState<string | null>(null)
  const openDetail = useCallback(
    (row: ClosedLooperPositionRow) => setDetailId(getRowId(row)),
    [],
  )
  const columns = usePortfolioLooperClosedColumns(openDetail)
  const detailRow = rows.find((row) => getRowId(row) === detailId)

  return (
    <SPortfolioTableWrapper>
      <TableContainer>
        <DataTable
          key={isMobile ? "mobile" : "desktop"}
          data={rows}
          columns={columns}
          size="small"
          fixedLayout={!isMobile}
          getRowId={getRowId}
          onRowClick={openDetail}
        />
      </TableContainer>
      {detailRow && (
        <LooperClosedPositionDetailModal
          row={detailRow}
          onClose={() => setDetailId(null)}
        />
      )}
    </SPortfolioTableWrapper>
  )
}
