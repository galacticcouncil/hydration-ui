import { DataTable } from "@galacticcouncil/ui/components"
import { useBreakpoints } from "@galacticcouncil/ui/theme"
import { SortingState } from "@tanstack/react-table"
import { FC, useCallback, useState } from "react"
import { useTranslation } from "react-i18next"

import { usePerpsOpenOrdersColumns } from "@/modules/perps/components/PerpsOpenOrders.columns"
import { PerpsPanelCards } from "@/modules/perps/components/PerpsPanelCards"
import { PerpsPanelEmptyState } from "@/modules/perps/components/PerpsPanelEmptyState"
import { PerpsOrder } from "@/modules/perps/PerpsPage.data"
import { useCancelOrder } from "@/modules/perps/PerpsPage.orders"
import { getMarketPair } from "@/modules/perps/utils/pair"
import { useToasts } from "@/states/toasts"

const INITIAL_SORTING: SortingState = [{ id: "timestamp", desc: true }]

type PerpsOpenOrdersProps = {
  orders: PerpsOrder[]
  isLoading: boolean
  onMarketSelect: (symbol: string) => void
}

export const PerpsOpenOrders: FC<PerpsOpenOrdersProps> = ({
  orders,
  isLoading,
  onMarketSelect,
}) => {
  const { t } = useTranslation("perps")
  const { gte } = useBreakpoints()
  const isWide = gte("md")
  const { pending, edit } = useToasts()
  const cancelOrder = useCancelOrder()
  const [cancelling, setCancelling] = useState<ReadonlySet<number>>(new Set())

  const { mutateAsync } = cancelOrder

  const onCancel = useCallback(
    async (order: PerpsOrder) => {
      const toast = {
        market: order.isListed
          ? t("pair", getMarketPair(order.symbol))
          : order.symbol,
      }
      const id = pending({ title: t("toast.cancelOrder.pending", toast) })
      setCancelling((current) => new Set(current).add(order.oid))

      try {
        await mutateAsync({ symbol: order.symbol, oid: order.oid })
        edit(id, {
          variant: "success",
          title: t("toast.cancelOrder.success", toast),
        })
      } catch (error) {
        edit(id, {
          variant: "error",
          title: t("toast.cancelOrder.error", {
            error: error instanceof Error ? error.message : String(error),
          }),
        })
      } finally {
        setCancelling((current) => {
          const next = new Set(current)
          next.delete(order.oid)
          return next
        })
      }
    },
    [t, pending, edit, mutateAsync],
  )

  const columns = usePerpsOpenOrdersColumns({
    cancelling,
    onMarketSelect,
    onCancel,
    isCompact: !isWide,
  })
  const emptyState = <PerpsPanelEmptyState tab="orders" isConnected />

  if (!isWide) {
    return (
      <PerpsPanelCards
        data={orders}
        columns={columns}
        isLoading={isLoading}
        initialSorting={INITIAL_SORTING}
        emptyState={emptyState}
        // The side shows under the pair in the card header.
        columnVisibility={{ isBuy: false }}
        paginated
        headerColumn="symbol"
        actionsColumn="cancel"
      />
    )
  }

  return (
    <DataTable
      data={orders}
      columns={columns}
      isLoading={isLoading}
      initialSorting={INITIAL_SORTING}
      // Market makers keep thousands of orders resting; render a page at a time.
      paginated
      emptyState={emptyState}
    />
  )
}
