import {
  Alert,
  Box,
  Button,
  Card,
  CardHeader,
  CardTitle,
  DataTable,
  Flex,
  Separator,
  TableContainer,
  Text,
  TextButton,
} from "@galacticcouncil/ui/components"
import { getToken, pxToRem } from "@galacticcouncil/ui/utils"
import { isSameDay } from "date-fns"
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
  const { t } = useTranslation(["strategies", "common"])
  const { data = [], isLoading, isError, refetch } = usePositionActivity(row)
  const columns = useLooperActivityColumns(row)
  const [isExpanded, setIsExpanded] = useState(false)

  return (
    <TableContainer as={Card}>
      <CardHeader>
        <CardTitle>{t("looper.activity.title")}</CardTitle>
      </CardHeader>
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
          sx={{
            // the day rows
            "tr[data-variable-height]:not([data-empty-state]) > td": {
              height: pxToRem(40),
            },
          }}
          data={isExpanded ? data : data.slice(0, COLLAPSED_ROWS)}
          columns={columns}
          isLoading={isLoading}
          skeletonRowCount={SKELETON_ROWS}
          getRowId={({ transactionHash, type }) => `${transactionHash}-${type}`}
          renderRowBefore={({ time }, previous) =>
            (!previous || !isSameDay(time * 1000, previous.time * 1000)) && (
              <Text fs="p5" fw={500} color={getToken("text.medium")}>
                {t("common:date.long", { value: new Date(time * 1000) })}
              </Text>
            )
          }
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
