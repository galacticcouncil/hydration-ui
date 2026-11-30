import { DataTable } from "@galacticcouncil/ui/components"
import { useBreakpoints } from "@galacticcouncil/ui/theme"
import { FC } from "react"

import { usePerpsBalancesColumns } from "@/modules/perps/components/PerpsBalances.columns"
import { PerpsPanelEmptyState } from "@/modules/perps/components/PerpsPanelEmptyState"
import { PerpsBalance } from "@/modules/perps/PerpsPage.data"

type PerpsBalancesProps = {
  balances: PerpsBalance[]
  isLoading: boolean
}

export const PerpsBalances: FC<PerpsBalancesProps> = ({
  balances,
  isLoading,
}) => {
  const { gte } = useBreakpoints()
  const columns = usePerpsBalancesColumns()
  const isWide = gte("md")

  return (
    <DataTable
      data={balances}
      columns={columns}
      isLoading={isLoading}
      columnVisibility={{ total: isWide, available: isWide }}
      emptyState={<PerpsPanelEmptyState tab="balances" isConnected />}
    />
  )
}
