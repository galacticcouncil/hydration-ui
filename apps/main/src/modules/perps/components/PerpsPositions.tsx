import { DataTable } from "@galacticcouncil/ui/components"
import { useBreakpoints } from "@galacticcouncil/ui/theme"
import { SortingState } from "@tanstack/react-table"
import { FC } from "react"

import { PerpsPanelCards } from "@/modules/perps/components/PerpsPanelCards"
import { PerpsPanelEmptyState } from "@/modules/perps/components/PerpsPanelEmptyState"
import {
  PerpsPositionActions,
  usePerpsPositionsColumns,
} from "@/modules/perps/components/PerpsPositions.columns"
import { PerpsPosition } from "@/modules/perps/PerpsPage.data"

const INITIAL_SORTING: SortingState = [{ id: "value", desc: true }]

type PerpsPositionsProps = PerpsPositionActions & {
  positions: PerpsPosition[]
  isLoading: boolean
}

export const PerpsPositions: FC<PerpsPositionsProps> = ({
  positions,
  isLoading,
  ...actions
}) => {
  const { gte } = useBreakpoints()
  const isWide = gte("md")
  const columns = usePerpsPositionsColumns(actions, !isWide)
  const emptyState = <PerpsPanelEmptyState tab="positions" isConnected />

  if (!isWide) {
    return (
      <PerpsPanelCards
        data={positions}
        columns={columns}
        isLoading={isLoading}
        initialSorting={INITIAL_SORTING}
        emptyState={emptyState}
        headerColumn="coin"
        actionsColumn="actions"
      />
    )
  }

  return (
    <DataTable
      data={positions}
      columns={columns}
      isLoading={isLoading}
      initialSorting={INITIAL_SORTING}
      emptyState={emptyState}
    />
  )
}
