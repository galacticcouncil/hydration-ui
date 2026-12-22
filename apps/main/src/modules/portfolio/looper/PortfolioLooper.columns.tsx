import { TableRowDetailsExpand, Text } from "@galacticcouncil/ui/components"
import { useBreakpoints } from "@galacticcouncil/ui/theme"
import { ColumnDef, createColumnHelper } from "@tanstack/react-table"
import { useMemo } from "react"
import { useTranslation } from "react-i18next"

import {
  PortfolioLooperActions,
  type PortfolioLooperActionsProps,
} from "@/modules/portfolio/looper/PortfolioLooperActions"
import { PortfolioLooperNetApy } from "@/modules/portfolio/looper/PortfolioLooperNetApy"
import { PortfolioLooperNetValue } from "@/modules/portfolio/looper/PortfolioLooperNetValue"
import { PortfolioLooperPnl } from "@/modules/portfolio/looper/PortfolioLooperPnl"
import { PortfolioLooperPosition } from "@/modules/portfolio/looper/PortfolioLooperPosition"
import { LooperHealthFactor } from "@/modules/strategies/looper/components/Shared/LooperHealthFactor"
import { LooperPnlLabel } from "@/modules/strategies/looper/components/Shared/LooperPnlLabel"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

export enum PortfolioLooperColumnId {
  Position = "position",
  NetValue = "netValue",
  Pnl = "pnl",
  NetApy = "netApy",
  HealthFactor = "healthFactor",
  Actions = "actions",
}

const columnHelper = createColumnHelper<LooperPositionRow>()

const sortable = { sortingFn: "basic", sortUndefined: "last" } as const

type PortfolioLooperColumnsOptions = Partial<
  Omit<PortfolioLooperActionsProps, "row">
> & {
  readonly onDetails?: (row: LooperPositionRow) => void
}

const noop = () => undefined

export const usePortfolioLooperColumns = ({
  isExiting = false,
  onAction = noop,
  onDetails,
}: PortfolioLooperColumnsOptions = {}) => {
  const { t } = useTranslation(["strategies", "common"])
  const { isMobile } = useBreakpoints()

  return useMemo(() => {
    const position = columnHelper.accessor(
      ({ collateral, debt }) => `${collateral.symbol}/${debt.symbol}`,
      {
        ...sortable,
        id: PortfolioLooperColumnId.Position,
        size: isMobile ? undefined : 230,
        header: t("common:position"),
        cell: ({ row }) => <PortfolioLooperPosition row={row.original} />,
      },
    )

    const netValue = columnHelper.accessor(
      ({ navUsd }) => navUsd ?? undefined,
      {
        ...sortable,
        id: PortfolioLooperColumnId.NetValue,
        size: isMobile ? undefined : 165,
        header: t("looper.positions.netValue"),
        meta: isMobile ? { sx: { textAlign: "right" } } : undefined,
        cell: ({ row }) =>
          isMobile ? (
            <TableRowDetailsExpand
              aria-label={t("common:details")}
              onClick={() => onDetails?.(row.original)}
            >
              <PortfolioLooperNetValue row={row.original} />
            </TableRowDetailsExpand>
          ) : (
            <PortfolioLooperNetValue row={row.original} />
          ),
      },
    )

    const pnl = columnHelper.accessor(({ pnl }) => pnl?.usd ?? undefined, {
      ...sortable,
      id: PortfolioLooperColumnId.Pnl,
      size: 120,
      header: () => <LooperPnlLabel />,
      cell: ({ row }) => <PortfolioLooperPnl row={row.original} />,
    })

    const netApy = columnHelper.accessor(({ netApy }) => netApy ?? undefined, {
      ...sortable,
      id: PortfolioLooperColumnId.NetApy,
      size: 115,
      header: t("looper.open.netApy"),
      cell: ({ row }) => <PortfolioLooperNetApy row={row.original} />,
    })

    const healthFactor = columnHelper.accessor("healthFactor", {
      ...sortable,
      id: PortfolioLooperColumnId.HealthFactor,
      size: 125,
      header: t("common:healthFactor"),
      cell: ({ getValue }) => (
        <Text as="span" fs="p4" fw={500} lh={1}>
          <LooperHealthFactor value={getValue()} />
        </Text>
      ),
    })

    const actions = columnHelper.display({
      id: PortfolioLooperColumnId.Actions,
      size: 165,
      header: t("common:actions"),
      meta: { sx: { textAlign: "right" } },
      cell: ({ row }) => (
        <PortfolioLooperActions
          row={row.original}
          isExiting={isExiting}
          onAction={onAction}
        />
      ),
    })

    return (
      isMobile
        ? [position, netValue]
        : [position, netValue, pnl, netApy, healthFactor, actions]
    ) as ColumnDef<LooperPositionRow>[]
  }, [isExiting, isMobile, onAction, onDetails, t])
}
