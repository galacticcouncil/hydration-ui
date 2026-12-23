import {
  Alert,
  Box,
  Button,
  DataTable,
  Flex,
  Paper,
  Separator,
  TableContainer,
  Text,
  TextButton,
} from "@galacticcouncil/ui/components"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { EmptyState } from "@/components/EmptyState"
import { useLooperActivityColumns } from "@/modules/strategies/looper/components/Positions/LooperActivity.columns"
import { usePositionActivity } from "@/modules/strategies/looper/hooks/usePositionActivity"
import {
  type ClosedLooperPositionRow,
  type LooperPositionRow,
} from "@/modules/strategies/looper/utils/positions"

const COLLAPSED_ROWS = 10
const SKELETON_ROWS = 3

type LooperActivityProps = {
  row: LooperPositionRow | ClosedLooperPositionRow
}

export const LooperActivity: React.FC<LooperActivityProps> = ({ row }) => {
  const { t } = useTranslation("strategies")
  const { data = [], isLoading, isError, refetch } = usePositionActivity(row)
  const columns = useLooperActivityColumns(row)
  const [isExpanded, setIsExpanded] = useState(false)

  return (
    <TableContainer as={Paper}>
      <Text as="h2" font="primary" fs="h7" fw={500} lh={1} p="l">
        {t("looper.activity.title")}
      </Text>
      <Separator />
      {isError ? (
        <Box p="l">
          <Alert
            variant="error"
            title={t("looper.activity.error")}
            action={
              <Button size="small" variant="tertiary" onClick={() => refetch()}>
                {t("looper.activity.retry")}
              </Button>
            }
          />
        </Box>
      ) : (
        <DataTable
          data={isExpanded ? data : data.slice(0, COLLAPSED_ROWS)}
          columns={columns}
          isLoading={isLoading}
          skeletonRowCount={SKELETON_ROWS}
          getRowId={({ transactionHash, type }) => `${transactionHash}-${type}`}
          emptyState={
            <EmptyState
              header={t("looper.activity.empty.header")}
              description={t("looper.activity.empty.description")}
            />
          }
        />
      )}
      {!isExpanded && data.length > COLLAPSED_ROWS && (
        <>
          <Separator />
          <Flex justify="center" p="l">
            <TextButton variant="underline" onClick={() => setIsExpanded(true)}>
              {t("looper.activity.showAll")}
            </TextButton>
          </Flex>
        </>
      )}
    </TableContainer>
  )
}
