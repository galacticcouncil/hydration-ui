import { LoadingButton } from "@galacticcouncil/ui/components"
import { createColumnHelper } from "@tanstack/react-table"
import { useMemo } from "react"
import { useTranslation } from "react-i18next"

import {
  PerpsOrderMarketCell,
  PerpsOrderSideCell,
  PerpsOrderTypeCell,
} from "@/modules/perps/components/PerpsOrderCells"
import { getPanelButtonProps } from "@/modules/perps/components/PerpsPanelCards"
import { PerpsOrder } from "@/modules/perps/PerpsPage.data"
import { getMarketPair } from "@/modules/perps/utils/pair"

const columnHelper = createColumnHelper<PerpsOrder>()

const nowrap = { sx: { whiteSpace: "nowrap" } } as const
const alignEnd = { sx: { textAlign: "end", whiteSpace: "nowrap" } } as const

type Props = {
  /** Orders with a cancel in flight. */
  cancelling: ReadonlySet<number>
  onMarketSelect: (symbol: string) => void
  onCancel: (order: PerpsOrder) => void
  /** Lays the cells out for the phone cards. */
  isCompact: boolean
}

export const usePerpsOpenOrdersColumns = ({
  cancelling,
  onMarketSelect,
  onCancel,
  isCompact,
}: Props) => {
  const { t } = useTranslation(["perps", "common"])

  return useMemo(() => {
    const buttonProps = getPanelButtonProps(isCompact)

    return [
      columnHelper.accessor("timestamp", {
        header: t("panel.orders.placed"),
        meta: nowrap,
        cell: ({ getValue }) =>
          t("common:date.datetime", { value: new Date(getValue()) }),
      }),
      columnHelper.accessor("symbol", {
        header: t("panel.orders.market"),
        enableSorting: false,
        cell: ({ row: { original } }) => (
          <PerpsOrderMarketCell
            order={original}
            withSide={isCompact}
            onMarketSelect={onMarketSelect}
          />
        ),
      }),
      columnHelper.accessor("orderType", {
        header: t("panel.orders.type"),
        enableSorting: false,
        cell: ({ row: { original } }) => (
          <PerpsOrderTypeCell order={original} />
        ),
      }),
      columnHelper.accessor("isBuy", {
        header: t("panel.orders.side"),
        enableSorting: false,
        cell: ({ row: { original } }) => (
          <PerpsOrderSideCell order={original} />
        ),
      }),
      columnHelper.accessor("size", {
        header: t("panel.orders.size"),
        meta: alignEnd,
        enableSorting: false,
        cell: ({ row: { original } }) =>
          original.isPositionTpsl
            ? t("panel.orders.size.position")
            : t("panel.orders.size.value", {
                filled: original.filled,
                size: original.size,
                coin: getMarketPair(original.symbol).base,
              }),
      }),
      columnHelper.accessor("price", {
        header: t("panel.orders.price"),
        meta: alignEnd,
        enableSorting: false,
        cell: ({ getValue }) => {
          const value = getValue()

          return value === null
            ? t("panel.orders.price.market")
            : t("common:number", { value })
        },
      }),
      columnHelper.accessor("trigger", {
        header: t("panel.orders.trigger"),
        meta: alignEnd,
        enableSorting: false,
        cell: ({ getValue }) => {
          const trigger = getValue()

          if (!trigger) return t("common:notAvailable")

          return t(
            trigger.isAbove
              ? "panel.orders.trigger.above"
              : "panel.orders.trigger.below",
            { value: trigger.price },
          )
        },
      }),
      columnHelper.display({
        id: "cancel",
        meta: alignEnd,
        cell: ({ row: { original } }) => (
          <LoadingButton
            {...buttonProps}
            width={isCompact ? "100%" : undefined}
            isLoading={cancelling.has(original.oid)}
            disabled={cancelling.has(original.oid)}
            onClick={() => onCancel(original)}
          >
            {t("panel.orders.cancel")}
          </LoadingButton>
        ),
      }),
    ]
  }, [t, cancelling, isCompact, onMarketSelect, onCancel])
}
