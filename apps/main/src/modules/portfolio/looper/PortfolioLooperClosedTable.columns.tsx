import {
  Amount,
  Flex,
  Skeleton,
  TableRowAction,
  TableRowDetailsExpand,
  Text,
} from "@galacticcouncil/ui/components"
import { useBreakpoints } from "@galacticcouncil/ui/theme"
import { getToken } from "@galacticcouncil/ui/utils"
import { type ColumnDef, createColumnHelper } from "@tanstack/react-table"
import { useMemo } from "react"
import { useTranslation } from "react-i18next"

import { LooperPayoutCell } from "@/modules/strategies/looper/components/Positions/LooperPayoutCell"
import { LooperPnlCell } from "@/modules/strategies/looper/components/Positions/LooperPnlCell"
import { LooperPositionCell } from "@/modules/strategies/looper/components/Positions/LooperPositionCell"
import { LooperClosedPnlBreakdown } from "@/modules/strategies/looper/components/Shared/LooperClosedPnlBreakdown"
import { type ClosedLooperPositionRow } from "@/modules/strategies/looper/utils/positions"

const columnHelper = createColumnHelper<ClosedLooperPositionRow>()

const sortable = { sortingFn: "basic", sortUndefined: "last" } as const

/** Sized to line up with the open positions. `onDetails` must be stable: rebuilt columns remount every cell. */
export const usePortfolioLooperClosedColumns = (
  onDetails: (row: ClosedLooperPositionRow) => void,
) => {
  const { t } = useTranslation(["looper", "common"])
  const { isMobile } = useBreakpoints()

  return useMemo(() => {
    const position = columnHelper.accessor(
      ({ collateral, debt }) => `${collateral.symbol}/${debt.symbol}`,
      {
        ...sortable,
        id: "position",
        size: isMobile ? undefined : 230,
        header: t("common:position"),
        cell: ({ row }) => <LooperPositionCell row={row.original} />,
      },
    )

    const deposited = columnHelper.accessor(
      ({ result }) => result?.deposited.usd,
      {
        ...sortable,
        id: "deposited",
        size: 165,
        header: t("positions.deposited"),
        cell: ({
          row: {
            original: { isLoading, result, collateral },
          },
        }) => {
          if (isLoading) return <Skeleton width="4em" height="1em" />
          if (!result)
            return (
              <Text fs="p4" fw={500} lh={1}>
                {t("common:notAvailable")}
              </Text>
            )
          return (
            <Amount
              value={t("common:currency", {
                value: result.deposited.amount,
                symbol: collateral.symbol,
              })}
              displayValue={t("common:currency", {
                value: result.deposited.usd,
              })}
            />
          )
        },
      },
    )

    const pnl = columnHelper.accessor(({ total }) => total.usd ?? undefined, {
      ...sortable,
      id: "pnl",
      size: isMobile ? undefined : 120,
      header: t("positions.pnlWithPercent"),
      meta: isMobile ? { sx: { textAlign: "right" } } : undefined,
      cell: ({ row: { original } }) => {
        const { result, total } = original
        const { usd, percent, isApprox, isLoading } = total
        const value = (
          <LooperPnlCell
            pnl={usd === null ? null : { usd, percent, isApprox }}
            isLoading={isLoading}
            breakdown={
              result && (
                <LooperClosedPnlBreakdown row={original} result={result} />
              )
            }
          />
        )
        return isMobile ? (
          <TableRowDetailsExpand
            aria-label={t("common:details")}
            onClick={() => onDetails(original)}
          >
            {value}
          </TableRowDetailsExpand>
        ) : (
          value
        )
      },
    })

    const payout = columnHelper.accessor(({ result }) => result?.paid.usd, {
      ...sortable,
      id: "payout",
      size: 115,
      header: t("closed.payout"),
      cell: ({ row }) => <LooperPayoutCell row={row.original} />,
    })

    const closedAt = columnHelper.accessor(
      ({ closedAt }) => closedAt ?? undefined,
      {
        ...sortable,
        id: "closedAt",
        size: 125,
        header: t("positions.closed"),
        cell: ({
          row: {
            original: { isLoading, closedAt },
          },
        }) =>
          isLoading ? (
            <Skeleton width="9em" height="1em" />
          ) : (
            <Text fs="p5" color={getToken("text.medium")}>
              {closedAt === null
                ? t("closed.unreadable")
                : t("common:date.daytime", { value: new Date(closedAt) })}
            </Text>
          ),
      },
    )

    const actions = columnHelper.display({
      id: "actions",
      size: 165,
      header: t("common:actions"),
      meta: { sx: { textAlign: "right" } },
      cell: ({ row }) => (
        <Flex justify="flex-end">
          <TableRowAction onClick={() => onDetails(row.original)}>
            {t("common:details")}
          </TableRowAction>
        </Flex>
      ),
    })

    return (
      isMobile
        ? [position, pnl]
        : [position, deposited, pnl, payout, closedAt, actions]
    ) as ColumnDef<ClosedLooperPositionRow>[]
  }, [isMobile, onDetails, t])
}
