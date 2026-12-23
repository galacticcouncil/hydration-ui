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
import { type SortingState } from "@tanstack/react-table"
import { Plus } from "lucide-react"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import {
  GROUP_COLUMN_ID,
  groupColumn,
  type LoopTableRow,
  useLooperPairColumns,
} from "@/modules/strategies/looper/components/AvailableLoops/LooperDetailsCard.columns"
import { CUSTOM_LOOPS_ENABLED } from "@/modules/strategies/looper/config/constants"
import {
  findLoopGroup,
  isCustomLoop,
  isNamedGroup,
  isOfferedInGroup,
  LOOP_GROUPS,
  type LooperPair,
} from "@/modules/strategies/looper/config/pairs"
import { type LooperPairRow } from "@/modules/strategies/looper/hooks/useLooperPairMetrics"
import { useLoopOptions } from "@/modules/strategies/looper/hooks/useLoopOptions"
import {
  getGroupBest,
  getGroupRisk,
} from "@/modules/strategies/looper/utils/loops"

const GROUP_SORT = { id: GROUP_COLUMN_ID, desc: false }

const LISTED_GROUP_COUNT = LOOP_GROUPS.filter((g) => g.enabled).length

type LooperDetailsCardProps = {
  pairs: LooperPairRow[]
  onCustomLoop: () => void
  onDeposit: (pair: LooperPair) => void
  onDetails: (pair: LooperPair) => void
}

export const LooperDetailsCard: React.FC<LooperDetailsCardProps> = ({
  pairs: listed,
  onCustomLoop,
  onDeposit,
  onDetails,
}) => {
  const { t } = useTranslation("strategies")
  const { gte } = useBreakpoints()
  const columns = useLooperPairColumns(onDeposit, onDetails)
  const { options } = useLoopOptions()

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
        pair: o.pair,
        maxNetApy: o.maxNetApy,
        maxNetApyLeverage: o.data.maxNetApyLeverage,
        maxLeverage: o.data.maxLeverage,
        supplyApy: o.data.supplyApy,
        borrowApy: o.data.borrowApy,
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
    if (!best) return { ...row, ...(groupRisk !== undefined && { groupRisk }) }
    const { pair: apyPair, ...figures } = best
    return {
      ...row,
      data: { ...row.data, ...figures },
      apyPair,
      ...(groupRisk !== undefined && { groupRisk }),
    }
  })
  const isLoading =
    pairs.every((p) => p.data === null) && pairs.some((p) => p.isLoading)

  const [sorting, setSorting] = useState<SortingState>([])
  const groupedSorting = [GROUP_SORT, ...sorting]
  const presets = pairs.filter((p) => !isCustomLoop(p.pair))
  const custom = pairs.filter((p) => isCustomLoop(p.pair))
  const customHeading = (
    <Text fs="p5" fw={500} color={getToken("text.medium")} mb="-base">
      {t("looper.details.customLoops")}
    </Text>
  )

  return (
    <Paper>
      <Flex p="l" align="center" justify="space-between" gap="m">
        <Text as="h2" font="primary" fs="base" fw={500}>
          {t("looper.details.title")}
        </Text>
        {CUSTOM_LOOPS_ENABLED && (
          <Button size="small" variant="accent" outline onClick={onCustomLoop}>
            <Icon size="s" component={Plus} />
            {t("looper.custom.title")}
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
