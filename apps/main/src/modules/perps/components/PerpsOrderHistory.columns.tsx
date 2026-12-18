import { Stack, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { createColumnHelper } from "@tanstack/react-table"
import { useMemo } from "react"
import { useTranslation } from "react-i18next"

import {
  PerpsOrderMarketCell,
  PerpsOrderSideCell,
  PerpsOrderTypeCell,
} from "@/modules/perps/components/PerpsOrderCells"
import { PerpsHistoricalOrder } from "@/modules/perps/PerpsPage.data"
import { OrderStatusKind } from "@/modules/perps/utils/orders"
import { getMarketPair } from "@/modules/perps/utils/pair"

const columnHelper = createColumnHelper<PerpsHistoricalOrder>()

const nowrap = { sx: { whiteSpace: "nowrap" } } as const
const alignEnd = { sx: { textAlign: "end", whiteSpace: "nowrap" } } as const

const STATUS_KEYS = {
  open: "panel.history.status.open",
  filled: "panel.history.status.filled",
  canceled: "panel.history.status.canceled",
  triggered: "panel.history.status.triggered",
  rejected: "panel.history.status.rejected",
} as const satisfies Record<OrderStatusKind, string>

const statusColor = (status: OrderStatusKind) => {
  if (status === "filled") return getToken("details.values.positive")
  if (status === "rejected") return getToken("details.values.negative")
  return undefined
}

export const usePerpsOrderHistoryColumns = (
  onMarketSelect: (symbol: string) => void,
  /** Below md the time goes under the date, so Status fits on a phone. */
  isCompact: boolean,
) => {
  const { t } = useTranslation(["perps", "common"])

  return useMemo(() => {
    const amount = (order: PerpsHistoricalOrder, value: number) =>
      order.isPositionTpsl
        ? t("panel.orders.size.position")
        : t("common:currency", {
            value,
            symbol: getMarketPair(order.symbol).base,
          })

    return [
      columnHelper.accessor("statusTimestamp", {
        header: t("panel.history.time"),
        meta: nowrap,
        cell: ({ getValue }) => {
          const value = new Date(getValue())

          if (!isCompact) return t("common:date.datetime", { value })

          return (
            <Stack>
              <span>{t("common:date.date", { value })}</span>
              <Text as="span" fs="p6" color={getToken("text.medium")}>
                {t("common:date.time", { value })}
              </Text>
            </Stack>
          )
        },
      }),
      columnHelper.accessor("symbol", {
        header: t("panel.history.market"),
        enableSorting: false,
        cell: ({ row: { original } }) => (
          <PerpsOrderMarketCell
            order={original}
            onMarketSelect={onMarketSelect}
          />
        ),
      }),
      columnHelper.accessor("orderType", {
        header: t("panel.history.type"),
        enableSorting: false,
        cell: ({ row: { original } }) => (
          <PerpsOrderTypeCell order={original} />
        ),
      }),
      columnHelper.accessor("isBuy", {
        header: t("panel.history.side"),
        enableSorting: false,
        cell: ({ row: { original } }) => (
          <PerpsOrderSideCell order={original} />
        ),
      }),
      columnHelper.accessor("size", {
        header: t("panel.history.size"),
        meta: alignEnd,
        enableSorting: false,
        cell: ({ row: { original } }) => amount(original, original.size),
      }),
      columnHelper.accessor("filled", {
        header: t("panel.history.filled"),
        meta: alignEnd,
        enableSorting: false,
        cell: ({ row: { original } }) =>
          original.isPositionTpsl
            ? t("common:notAvailable")
            : amount(original, original.filled),
      }),
      columnHelper.accessor("price", {
        header: t("panel.history.price"),
        meta: alignEnd,
        enableSorting: false,
        cell: ({ getValue }) => {
          const value = getValue()

          return value === null
            ? t("panel.orders.price.market")
            : t("common:number", { value })
        },
      }),
      columnHelper.accessor("status", {
        header: t("panel.history.status"),
        meta: alignEnd,
        enableSorting: false,
        cell: ({ getValue }) => (
          <Text as="span" color={statusColor(getValue())}>
            {t(STATUS_KEYS[getValue()])}
          </Text>
        ),
      }),
    ]
  }, [t, onMarketSelect, isCompact])
}
