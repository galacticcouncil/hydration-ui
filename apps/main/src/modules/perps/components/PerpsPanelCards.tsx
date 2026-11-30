import {
  DATA_TABLE_DEFAULT_PAGE_SIZE,
  DataTablePagination,
  DataTableProps,
  Grid,
  Paper,
  Separator,
  Stack,
  Text,
  useDataTable,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import {
  Cell,
  flexRender,
  SortingState,
  VisibilityState,
} from "@tanstack/react-table"
import { ReactNode } from "react"

/**
 * Row buttons: small and muted in the table; full size and outlined on the
 * cards, where muted reads as disabled against the card.
 */
export const getPanelButtonProps = (isCompact: boolean) =>
  isCompact
    ? ({ size: "medium", variant: "tertiary" } as const)
    : ({ size: "small", variant: "muted" } as const)

type PerpsPanelCardsProps<T> = {
  data: T[]
  columns: DataTableProps<T>["columns"]
  isLoading: boolean
  emptyState: ReactNode
  initialSorting: SortingState
  columnVisibility?: VisibilityState
  paginated?: boolean
  /** The column that heads each card: the market, with the side under it. */
  headerColumn: string
  /** The column spanning each card's foot: its buttons, full width. */
  actionsColumn: string
}

/**
 * The panel's rows as cards for phones, built from the table's own columns:
 * the header column on top, every other titled column in a two-column grid,
 * then the actions.
 */
export const PerpsPanelCards = <T,>({
  data,
  columns,
  isLoading,
  emptyState,
  initialSorting,
  columnVisibility,
  paginated = false,
  headerColumn,
  actionsColumn,
}: PerpsPanelCardsProps<T>) => {
  const table = useDataTable({
    data,
    columns,
    isLoading,
    paginated,
    skeletonRowCount: 3,
    initialState: {
      sorting: initialSorting,
      pagination: { pageIndex: 0, pageSize: DATA_TABLE_DEFAULT_PAGE_SIZE },
    },
    state: columnVisibility && { columnVisibility },
  })

  const rows = table.getRowModel().rows

  if (!isLoading && rows.length === 0) {
    return emptyState
  }

  const render = (cell: Cell<T, unknown>) =>
    flexRender(cell.column.columnDef.cell, cell.getContext())

  return (
    <>
      <Stack gap="m" p="l">
        {rows.map((row) => {
          const cells = row.getVisibleCells()
          const header = cells.find((cell) => cell.column.id === headerColumn)
          const actions = cells.find((cell) => cell.column.id === actionsColumn)

          return (
            <Paper key={row.id} p="l" shadow={false} bg="dim" borderRadius="m">
              {header && render(header)}
              <Separator my="base" />
              <Grid columns={2} columnGap="l" rowGap="base" align="start">
                {cells.flatMap((cell) => {
                  const title = cell.column.columnDef.header

                  if (
                    cell === header ||
                    cell === actions ||
                    typeof title !== "string"
                  ) {
                    return []
                  }

                  return (
                    <Stack key={cell.id} gap="xs" minWidth={0}>
                      <Text fs="p6" color={getToken("text.medium")}>
                        {title}
                      </Text>
                      <Text as="div" fs="p5" fw={500}>
                        {render(cell)}
                      </Text>
                    </Stack>
                  )
                })}
              </Grid>
              {actions && <Stack mt="l">{render(actions)}</Stack>}
            </Paper>
          )
        })}
      </Stack>
      {!isLoading && paginated && table.getPageCount() > 1 && (
        <DataTablePagination table={table} />
      )}
    </>
  )
}
