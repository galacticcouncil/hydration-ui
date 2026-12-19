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
  type LoopTableRow,
  type MultiplyPairRow,
  useMultiplyPairColumns,
} from "@/modules/strategies/multiply/components/MultiplyPairs.columns"
import { CUSTOM_LOOPS_ENABLED } from "@/modules/strategies/multiply/config/constants"
import {
  findLoopGroup,
  isCustomLoop,
  isNamedGroup,
  isOfferedInGroup,
  LOOP_GROUPS,
  type MultiplyPair,
} from "@/modules/strategies/multiply/config/pairs"
import { useLoopOptions } from "@/modules/strategies/multiply/hooks/useLoopOptions"
import {
  getGroupBest,
  getGroupRisk,
} from "@/modules/strategies/multiply/utils/loops"

const GROUP_SORT = { id: "group", desc: false }

const LISTED_GROUP_COUNT = LOOP_GROUPS.filter((g) => g.enabled).length

const groupColumn: ColumnDef<LoopTableRow> = {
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
  pairs: listed,
  onCustomLoop,
  onDeposit,
  onDetails,
}) => {
  const { t } = useTranslation("strategies")
  const { gte } = useBreakpoints()
  const columns = useMultiplyPairColumns(onDeposit, onDetails)
  const { options } = useLoopOptions()

  // a group row shows its best APY and best leverage across all its loops,
  // each on its own (they may come from different loops); Long and Short also
  // show the group's worst risk
  const pairs = listed.map((row): LoopTableRow => {
    const group = findLoopGroup(
      row.pair.collateralAssetId,
      row.pair.debtAssetId,
    )
    if (!group || !row.data || !options) return row
    const loops = options.filter((o) =>
      isOfferedInGroup(group, o.pair.collateralAssetId, o.pair.debtAssetId),
    )
    const best = getGroupBest(
      loops.map((o) => ({
        maxNetApy: o.maxNetApy,
        maxLeverage: o.data.maxLeverage,
        unavailable: o.unavailable,
      })),
    )
    const groupRisk = isNamedGroup(group)
      ? getGroupRisk(
          loops.map((o) => ({
            pair: o.pair,
            risk: o.risk,
            hf: o.data.maxLeverageHf,
            unavailable: o.unavailable,
          })),
        )
      : undefined
    return {
      ...row,
      data: best ? { ...row.data, ...best } : row.data,
      ...(groupRisk !== undefined && { groupRisk }),
    }
  })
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
        {CUSTOM_LOOPS_ENABLED && (
          <Button size="small" variant="accent" outline onClick={onCustomLoop}>
            <Icon size="s" component={Plus} />
            {t("multiply.custom.cta")}
          </Button>
        )}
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
            skeletonRowCount={LISTED_GROUP_COUNT}
            size="small"
          />
        </TableContainer>
      ) : (
        <Stack p="m" gap="m">
          <CardTable
            data={presets}
            columns={columns}
            isLoading={isLoading}
            skeletonRowCount={LISTED_GROUP_COUNT}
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
