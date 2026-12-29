import {
  Alert,
  Box,
  Button,
  Flex,
  Separator,
  Skeleton,
  Stack,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { EmptyState } from "@/components/EmptyState"
import {
  TransactionItemMobileAction,
  TransactionItemMobileContainer,
} from "@/components/TransactionItem/TransactionItemMobile"
import { LooperActivityItem } from "@/modules/strategies/looper/components/Positions/LooperActivityItem"
import { usePositionActivity } from "@/modules/strategies/looper/hooks/usePositionActivity"
import {
  type ClosedLooperPositionRow,
  type LooperPositionRow,
} from "@/modules/strategies/looper/utils/positions"

// each row reads its explorer link from the chain
const COLLAPSED_ROWS = 10
const SKELETON_ROWS = 3

type LooperActivityListProps = {
  row: LooperPositionRow | ClosedLooperPositionRow
}

export const LooperActivityList: React.FC<LooperActivityListProps> = ({
  row,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const { data = [], isLoading, isError, refetch } = usePositionActivity(row)
  const [isExpanded, setIsExpanded] = useState(false)

  if (isError) {
    return (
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
    )
  }

  if (!isLoading && !data.length) {
    return (
      <EmptyState
        header={t("looper.activity.empty.header")}
        description={t("looper.activity.empty.description")}
      />
    )
  }

  return (
    <Box bg={getToken("surfaces.containers.dim.dimOnBg")}>
      <TransactionItemMobileContainer>
        <Flex justify="space-between" align="center" flex={1} py="s" px="l">
          <Text fw={500} fs="p6" lh={1.4} color={getToken("text.medium")}>
            {t("common:type")}/{t("common:date")}
          </Text>
          <Text fw={500} fs="p6" lh={1.4} color={getToken("text.medium")}>
            {t("common:amount")}/{t("common:details")}
          </Text>
        </Flex>
        <TransactionItemMobileAction />
      </TransactionItemMobileContainer>
      <Separator />
      <Stack separated>
        {isLoading
          ? Array.from({ length: SKELETON_ROWS }, (_, index) => (
              <Flex key={index} justify="space-between" gap="xl" p="l">
                <Stack flex={1}>
                  <Skeleton width="50%" />
                  <Skeleton width="70%" height="0.75em" />
                </Stack>
                <Skeleton width="30%" sx={{ flex: 1, textAlign: "center" }} />
              </Flex>
            ))
          : (isExpanded ? data : data.slice(0, COLLAPSED_ROWS)).map(
              (activity) => (
                <LooperActivityItem
                  key={`${activity.transactionHash}-${activity.type}`}
                  activity={activity}
                  row={row}
                />
              ),
            )}
      </Stack>
      {!isExpanded && data.length > COLLAPSED_ROWS && (
        <>
          <Separator />
          <Flex justify="center" p="l">
            <Button
              variant="tertiary"
              outline
              onClick={() => setIsExpanded(true)}
            >
              {t("looper.activity.showAll")}
            </Button>
          </Flex>
        </>
      )}
    </Box>
  )
}
