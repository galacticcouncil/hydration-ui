import { Skeleton, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { type ColumnDef, createColumnHelper } from "@tanstack/react-table"
import { useMemo } from "react"
import { useTranslation } from "react-i18next"

import { LooperPnlCell } from "@/modules/strategies/looper/components/Positions/LooperPnlCell"
import { LooperPositionCell } from "@/modules/strategies/looper/components/Positions/LooperPositionCell"
import {
  FROM_MEDIUM,
  FROM_SMALL,
} from "@/modules/strategies/looper/components/Positions/LooperPositionsTable.styled"
import { LooperRowDetailsButton } from "@/modules/strategies/looper/components/Positions/LooperRowDetailsButton"
import { BreakdownValue } from "@/modules/strategies/looper/components/Shared/BreakdownValue"
import { LooperClosedPnlBreakdown } from "@/modules/strategies/looper/components/Shared/LooperClosedPnlBreakdown"
import { LooperPayoutBreakdown } from "@/modules/strategies/looper/components/Shared/LooperPayoutBreakdown"
import {
  type ClosedLooperPositionRow,
  getPayouts,
} from "@/modules/strategies/looper/utils/positions"

const columnHelper = createColumnHelper<ClosedLooperPositionRow>()

const sortable = { sortingFn: "basic", sortUndefined: "last" } as const

/** `onDetails` must be stable: rebuilt columns remount every cell. */
export const useLooperClosedPositionsColumns = (
  onDetails: (row: ClosedLooperPositionRow) => void,
) => {
  const { t } = useTranslation(["strategies", "common"])

  return useMemo(
    () =>
      [
        columnHelper.accessor(
          ({ collateral, debt }) => `${collateral.symbol}/${debt.symbol}`,
          {
            ...sortable,
            id: "position",
            header: t("common:position"),
            cell: ({ row }) => <LooperPositionCell row={row.original} />,
          },
        ),
        columnHelper.accessor(({ closedAt }) => closedAt ?? undefined, {
          ...sortable,
          id: "closedAt",
          header: t("looper.positions.closed"),
          meta: { className: FROM_MEDIUM },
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
                  ? t("looper.closed.unreadable")
                  : t("common:date.daytime", { value: new Date(closedAt) })}
              </Text>
            ),
        }),
        columnHelper.accessor(({ total }) => total.usd ?? undefined, {
          ...sortable,
          id: "pnl",
          header: t("looper.positions.pnlWithPercent"),
          cell: ({ row: { original } }) => {
            const { result, total } = original
            const { usd, percent, isApprox, isLoading } = total
            return (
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
          },
        }),
        columnHelper.accessor(({ result }) => result?.paid.usd, {
          ...sortable,
          id: "payout",
          header: t("looper.closed.payout"),
          meta: { className: FROM_SMALL },
          cell: ({ row: { original } }) => {
            const { isLoading, result } = original
            const payouts = getPayouts(original)
            if (isLoading) return <Skeleton width="4em" height="1em" />
            return (
              <Text
                as="div"
                fs="p4"
                fw={500}
                lh={1}
                width="fit-content"
                // the tooltip's clicks bubble through its portal to the clickable row
                onClick={(e) => e.stopPropagation()}
              >
                {result ? (
                  <BreakdownValue
                    breakdown={
                      payouts.length > 0 && (
                        <LooperPayoutBreakdown payouts={payouts} />
                      )
                    }
                  >
                    {t("common:currency", { value: result.paid.usd })}
                  </BreakdownValue>
                ) : (
                  t("common:notAvailable")
                )}
              </Text>
            )
          },
        }),
        columnHelper.display({
          id: "actions",
          meta: { sx: { textAlign: "right" } },
          cell: ({ row }) => (
            <LooperRowDetailsButton onClick={() => onDetails(row.original)} />
          ),
        }),
      ] as ColumnDef<ClosedLooperPositionRow>[],
    [t, onDetails],
  )
}
