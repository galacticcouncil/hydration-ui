import { DataTable } from "@galacticcouncil/ui/components"
import { FC } from "react"

import {
  type LiquidityPositionRow,
  LiquidityPositionsColumnId,
  useLiquidityPositionsColumns,
} from "@/modules/portfolio/overview/MyLiquidity/LiquidityPositionsTable.columns"

type Props = {
  readonly rows: LiquidityPositionRow[]
}

export const LiquidityPositionsTable: FC<Props> = ({ rows }) => {
  const columns = useLiquidityPositionsColumns()

  return (
    <DataTable
      variant="cards"
      size="small"
      data={rows}
      columns={columns}
      columnVisibility={{
        [LiquidityPositionsColumnId.Initial]: rows.some((row) => row.initial),
        [LiquidityPositionsColumnId.Farms]: rows.some(
          (row) => row.farms?.rewardAssetIds.length,
        ),
      }}
    />
  )
}
