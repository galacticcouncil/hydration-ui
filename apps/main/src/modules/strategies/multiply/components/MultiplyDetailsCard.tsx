import {
  Button,
  CardTable,
  DataTable,
  Flex,
  Icon,
  Paper,
  Separator,
  Stack,
  TableContainer,
  Text,
} from "@galacticcouncil/ui/components"
import { useBreakpoints } from "@galacticcouncil/ui/theme"
import { getToken } from "@galacticcouncil/ui/utils"
import { type ColumnDef, type SortingState } from "@tanstack/react-table"
import { Plus } from "lucide-react"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import {
  type MultiplyPairRow,
  useMultiplyPairColumns,
} from "@/modules/strategies/multiply/components/MultiplyPairs.columns"
import {
  isCustomLoop,
  type MultiplyPair,
} from "@/modules/strategies/multiply/config/pairs"

const GROUP_SORT = { id: "group", desc: false }

const groupColumn: ColumnDef<MultiplyPairRow> = {
  id: GROUP_SORT.id,
  accessorFn: (row) => (isCustomLoop(row.pair) ? 1 : 0),
}

type MultiplyDetailsCardProps = {
  pairs: MultiplyPairRow[]
  onCustomLoop: () => void
  onDeposit: (pair: MultiplyPair) => void
  onDetails: (pair: MultiplyPair) => void
}

export const MultiplyDetailsCard: React.FC<MultiplyDetailsCardProps> = ({
  pairs,
  onCustomLoop,
  onDeposit,
  onDetails,
}) => {
  const { t } = useTranslation("strategies")
  const { gte } = useBreakpoints()
  const columns = useMultiplyPairColumns(onDeposit, onDetails)
  const isLoading =
    pairs.every((p) => p.data === null) && pairs.some((p) => p.isLoading)

  // custom loops stay below the presets whatever the sort: a hidden group
  // column always sorts first
  const [sorting, setSorting] = useState<SortingState>([])
  const groupedSorting = [GROUP_SORT, ...sorting]
  const presets = pairs.filter((p) => !isCustomLoop(p.pair))
  const custom = pairs.filter((p) => isCustomLoop(p.pair))
  const customHeading = (
    <Text fs="p5" fw={500} color={getToken("text.medium")} mb="-base">
      {t("multiply.details.customLoops")}
    </Text>
  )

  return (
    <Paper>
      <Flex p="l" align="center" justify="space-between" gap="m">
        <Text as="h2" font="primary" fs="base" fw={500}>
          {t("multiply.details.title")}
        </Text>
        <Button size="small" variant="accent" outline onClick={onCustomLoop}>
          <Icon size="s" component={Plus} />
          {t("multiply.custom.cta")}
        </Button>
      </Flex>
      <Separator />
      {gte("xl") ? (
        <TableContainer borderRadius="xl">
          <DataTable
            data={pairs}
            columns={[groupColumn, ...columns]}
            columnVisibility={{ [GROUP_SORT.id]: false }}
            sorting={groupedSorting}
            onSortingChange={(updater) => {
              const next =
                typeof updater === "function"
                  ? updater(groupedSorting)
                  : updater
              setSorting(next.filter((s) => s.id !== GROUP_SORT.id))
            }}
            renderRowBefore={(row, previous) =>
              isCustomLoop(row.pair) &&
              (!previous || !isCustomLoop(previous.pair)) &&
              customHeading
            }
            onRowClick={(row) => onDetails(row.pair)}
            isLoading={isLoading}
            size="small"
          />
        </TableContainer>
      ) : (
        <Stack p="m" gap="m">
          <CardTable
            data={presets}
            columns={columns}
            isLoading={isLoading}
            statsColumns={2}
          />
          {custom.length > 0 && !isLoading && (
            <>
              {customHeading}
              <CardTable data={custom} columns={columns} statsColumns={2} />
            </>
          )}
        </Stack>
      )}
    </Paper>
  )
}
