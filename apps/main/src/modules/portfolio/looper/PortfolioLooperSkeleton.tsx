import { DataTable, TableContainer } from "@galacticcouncil/ui/components"
import { useBreakpoints } from "@galacticcouncil/ui/theme"
import { FC } from "react"

import { usePortfolioLooperColumns } from "@/modules/portfolio/looper/PortfolioLooper.columns"
import { SPortfolioTableWrapper } from "@/modules/portfolio/overview/PortfolioOverview.styled"

export const PortfolioLooperSkeleton: FC = () => {
  const { isMobile } = useBreakpoints()
  const columns = usePortfolioLooperColumns()

  return (
    <SPortfolioTableWrapper>
      <TableContainer>
        <DataTable
          isLoading
          skeletonRowCount={3}
          data={[]}
          columns={columns}
          size="small"
          fixedLayout={!isMobile}
        />
      </TableContainer>
    </SPortfolioTableWrapper>
  )
}
