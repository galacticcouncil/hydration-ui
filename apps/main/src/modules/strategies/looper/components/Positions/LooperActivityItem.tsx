import { Flex, Text } from "@galacticcouncil/ui/components"
import { getToken, pxToRem } from "@galacticcouncil/ui/utils"
import { useTranslation } from "react-i18next"

import { DateText } from "@/components/RelativeDateText"
import {
  TransactionItemMobileContainer,
  TransactionItemMobileLink,
} from "@/components/TransactionItem/TransactionItemMobile"
import {
  type ActivityPosition,
  useActivityDescription,
} from "@/modules/strategies/looper/hooks/useActivityDescription"
import { type PositionActivityRow } from "@/modules/strategies/looper/hooks/usePositionPnlHistory"
import { activityTypeKeys } from "@/modules/strategies/looper/utils/activity"

type LooperActivityItemProps = {
  activity: PositionActivityRow
  row: ActivityPosition
}

export const LooperActivityItem: React.FC<LooperActivityItemProps> = ({
  activity,
  row,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const { amount, usd, detail, link } = useActivityDescription(activity, row)

  return (
    <TransactionItemMobileContainer>
      <Flex justify="space-between" gap="m" flex={1} p="l">
        <Flex direction="column" gap="xs">
          <Text fw={500} fs="p4" lh={1} color={getToken("text.high")}>
            {t(`looper.activity.type.${activityTypeKeys[activity.type]}`)}
          </Text>
          <DateText
            date={new Date(activity.time * 1000)}
            fw={500}
            fs="p6"
            lh={1.4}
            color={getToken("text.low")}
          />
        </Flex>
        <Flex direction="column" justify="center" align="end" gap="s">
          {amount && (
            <Text fw={500} fs="p4" lh={1} color={getToken("text.high")}>
              {amount}{" "}
              {usd && (
                <Text as="span" color={getToken("text.medium")}>
                  {t("common:parenthesized", { value: usd })}
                </Text>
              )}
            </Text>
          )}
          {detail && (
            <Text
              fs="p5"
              lh={1.4}
              align="right"
              maxWidth={pxToRem(240)}
              color={getToken("text.medium")}
            >
              {detail}
            </Text>
          )}
        </Flex>
      </Flex>
      <TransactionItemMobileLink link={link} />
    </TransactionItemMobileContainer>
  )
}
