import { Amount, Box, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { type ColumnDef, createColumnHelper } from "@tanstack/react-table"
import { useMemo } from "react"
import { useTranslation } from "react-i18next"

import { PortfolioLooperNetApy } from "@/modules/portfolio/looper/PortfolioLooperNetApy"
import { LooperKindTitle } from "@/modules/strategies/looper/components/Positions/LooperKindTitle"
import { LooperLiquidationPriceCell } from "@/modules/strategies/looper/components/Positions/LooperLiquidationPriceCell"
import { LooperLiquidationWarning } from "@/modules/strategies/looper/components/Positions/LooperLiquidationWarning"
import { LooperPnlCell } from "@/modules/strategies/looper/components/Positions/LooperPnlCell"
import { LooperPositionCell } from "@/modules/strategies/looper/components/Positions/LooperPositionCell"
import {
  LooperPositionRowActions,
  type LooperPositionRowActionsProps,
  type LooperPositionTableRow,
} from "@/modules/strategies/looper/components/Positions/LooperPositionRowActions"
import {
  BELOW_MEDIUM,
  BELOW_SMALL,
  FROM_MEDIUM,
  FROM_SMALL,
} from "@/modules/strategies/looper/components/Positions/LooperPositionsTable.styled"
import { LooperPnlBreakdown } from "@/modules/strategies/looper/components/Shared/LooperPnlBreakdown"
import { LooperPnlLabel } from "@/modules/strategies/looper/components/Shared/LooperPnlLabel"
import { LooperStatusChip } from "@/modules/strategies/looper/components/Shared/LooperStatusChip"
import { type LoopKind } from "@/modules/strategies/looper/utils/loops"

const columnHelper = createColumnHelper<LooperPositionTableRow>()

const KIND_FIGURE_WIDTH = 160

const sortable = { sortingFn: "basic", sortUndefined: "last" } as const

/** The callbacks must be stable: rebuilt columns remount every cell. */
export const useLooperPositionsColumns = ({
  kind,
  onAction,
  onResume,
}: Omit<LooperPositionRowActionsProps, "row"> & { kind: LoopKind }) => {
  const { t } = useTranslation(["strategies", "common"])

  return useMemo(
    () =>
      [
        columnHelper.display({
          id: "position",
          size: 220,
          header: () => <LooperKindTitle kind={kind} />,
          cell: ({ row: { original } }) => {
            const { status, position, shownSize } = original
            return (
              <LooperPositionCell
                row={original}
                warning={
                  <LooperLiquidationWarning
                    row={original}
                    className={BELOW_SMALL}
                  />
                }
              >
                {status === "active" ? (
                  <Text
                    className={BELOW_MEDIUM}
                    fs="p6"
                    lh={1}
                    color={getToken("text.low")}
                  >
                    {t("common:currency", { value: shownSize.usd ?? 0 })}
                  </Text>
                ) : (
                  <span
                    className={status === "paused" ? undefined : BELOW_MEDIUM}
                  >
                    <LooperStatusChip
                      status={status}
                      position={position}
                      size="extra-small"
                    />
                  </span>
                )}
              </LooperPositionCell>
            )
          },
        }),
        columnHelper.accessor(({ shownSize }) => shownSize.usd ?? undefined, {
          ...sortable,
          id: "size",
          size: 148,
          header: t("looper.trade.size"),
          meta: { className: FROM_MEDIUM },
          cell: ({
            row: {
              original: { shownSize },
            },
          }) => (
            <Amount
              value={
                shownSize.amount === null
                  ? t("common:notAvailable")
                  : t("common:currency", {
                      value: shownSize.amount,
                      symbol: shownSize.symbol,
                    })
              }
              displayValue={
                shownSize.usd === null
                  ? t("common:notAvailable")
                  : t("common:currency", { value: shownSize.usd })
              }
            />
          ),
        }),
        columnHelper.accessor(({ pnl }) => pnl?.usd ?? undefined, {
          ...sortable,
          id: "pnl",
          size: 100,
          header: () => (
            // keeps the sort arrows on the label's line
            <Box display="inline-block">
              <LooperPnlLabel hasPercent />
            </Box>
          ),
          cell: ({ row: { original } }) => (
            <LooperPnlCell
              pnl={original.pnl}
              isLoading={original.isPnlLoading}
              breakdown={
                original.pnl && (
                  <LooperPnlBreakdown
                    row={original}
                    pnl={original.pnl}
                    hideDefinition
                  />
                )
              }
            />
          ),
        }),
        kind === "directional"
          ? columnHelper.accessor("healthFactor", {
              // prices of different assets don't compare, how close they are does
              ...sortable,
              id: "liquidationPrice",
              size: KIND_FIGURE_WIDTH,
              header: t("looper.trade.liquidationPrice"),
              meta: { className: FROM_SMALL },
              cell: ({ row }) => (
                <LooperLiquidationPriceCell row={row.original} />
              ),
            })
          : columnHelper.accessor(({ netApy }) => netApy ?? undefined, {
              ...sortable,
              id: "netApy",
              size: KIND_FIGURE_WIDTH,
              header: t("looper.open.netApy"),
              meta: { className: FROM_SMALL },
              cell: ({ row }) => <PortfolioLooperNetApy row={row.original} />,
            }),
        columnHelper.display({
          id: "actions",
          size: 170,
          header: () => (
            <span className={FROM_MEDIUM}>{t("common:actions")}</span>
          ),
          meta: { sx: { textAlign: "right" } },
          cell: ({ row }) => (
            <LooperPositionRowActions
              row={row.original}
              onAction={onAction}
              onResume={onResume}
            />
          ),
        }),
      ] as ColumnDef<LooperPositionTableRow>[],
    [t, kind, onAction, onResume],
  )
}
