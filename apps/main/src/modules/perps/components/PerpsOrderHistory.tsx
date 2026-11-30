import { DataTable } from "@galacticcouncil/ui/components"
import { useBreakpoints } from "@galacticcouncil/ui/theme"
import { FC } from "react"

import { usePerpsOrderHistoryColumns } from "@/modules/perps/components/PerpsOrderHistory.columns"
import { PerpsPanelEmptyState } from "@/modules/perps/components/PerpsPanelEmptyState"
import { usePerpsOrderHistory } from "@/modules/perps/PerpsPage.data"

type PerpsOrderHistoryProps = {
  onMarketSelect: (symbol: string) => void
}

export const PerpsOrderHistory: FC<PerpsOrderHistoryProps> = ({
  onMarketSelect,
}) => {
  const { gte } = useBreakpoints()
  const { orders, isLoading } = usePerpsOrderHistory()
  const isWide = gte("md")
  const columns = usePerpsOrderHistoryColumns(onMarketSelect, !isWide)

  return (
    <DataTable
      data={orders}
      columns={columns}
      isLoading={isLoading}
      size={isWide ? "medium" : "small"}
      paginated
      columnVisibility={{
        orderType: isWide,
        size: isWide,
        filled: isWide,
        price: isWide,
      }}
      emptyState={<PerpsPanelEmptyState tab="history" isConnected />}
    />
  )
}
