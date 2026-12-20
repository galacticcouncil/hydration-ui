import {
  DataTable,
  Modal,
  TableContainer,
} from "@galacticcouncil/ui/components"
import { useBreakpoints } from "@galacticcouncil/ui/theme"
import { FC, useCallback, useState } from "react"

import { SortingProps } from "@/hooks/useDataTableUrlSorting"
import { usePortfolioLooperColumns } from "@/modules/portfolio/looper/PortfolioLooper.columns"
import { type PortfolioLooperActionsProps } from "@/modules/portfolio/looper/PortfolioLooperActions"
import { PortfolioLooperDetails } from "@/modules/portfolio/looper/PortfolioLooperDetails"
import { SPortfolioTableWrapper } from "@/modules/portfolio/overview/PortfolioOverview.styled"
import { type LoopKind } from "@/modules/strategies/looper/utils/loops"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type PortfolioLooperTableProps = Omit<PortfolioLooperActionsProps, "row"> & {
  readonly kind: LoopKind
  readonly rows: LooperPositionRow[]
  readonly sortingProps: SortingProps
}

const getRowId = ({ position }: LooperPositionRow) => position.id.toString()

export const PortfolioLooperTable: FC<PortfolioLooperTableProps> = ({
  kind,
  rows,
  sortingProps,
  isExiting,
  onAction,
}) => {
  const { isMobile } = useBreakpoints()
  const [detailsId, setDetailsId] = useState<string | null>(null)
  const [isDetailsOpen, setIsDetailsOpen] = useState(false)
  const openDetails = useCallback((row: LooperPositionRow) => {
    setDetailsId(getRowId(row))
    setIsDetailsOpen(true)
  }, [])
  const columns = usePortfolioLooperColumns({
    isExiting,
    onAction,
    onDetails: openDetails,
  })
  const openPnlHistory =
    kind === "directional"
      ? ({ position }: LooperPositionRow) =>
          onAction({ action: "pnlHistory", position })
      : undefined
  const details = rows.find((row) => getRowId(row) === detailsId)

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
          {...sortingProps}
          onRowClick={isMobile ? openDetails : openPnlHistory}
        />
      </TableContainer>
      <Modal
        open={isDetailsOpen && !!details && isMobile}
        onOpenChange={setIsDetailsOpen}
      >
        {details && (
          <PortfolioLooperDetails
            row={details}
            isExiting={isExiting}
            onAction={(modal) => {
              if (modal.action !== "pnlHistory") setIsDetailsOpen(false)
              onAction(modal)
            }}
          />
        )}
      </Modal>
    </SPortfolioTableWrapper>
  )
}
