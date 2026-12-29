import {
  Flex,
  Skeleton,
  Text,
  ValueStats,
} from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { BreakdownValue } from "@/modules/strategies/looper/components/Shared/BreakdownValue"
import { LooperPnlBreakdown } from "@/modules/strategies/looper/components/Shared/LooperPnlBreakdown"
import { LooperPnlValue } from "@/modules/strategies/looper/components/Shared/LooperPnlValue"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type LooperPositionPnlProps = {
  row: LooperPositionRow
}

export const LooperPositionPnl: React.FC<LooperPositionPnlProps> = ({
  row,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const { pnl, isPnlLoading } = row

  return (
    <ValueStats
      wrap
      size="small"
      font="secondary"
      label={t("looper.positions.pnl")}
      customValue={
        // the tooltip's clicks bubble through its portal to the clickable position
        <Flex
          width="fit-content"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <Text as="div" fs="p3" fw={500} lh={1} whiteSpace="nowrap">
            {isPnlLoading ? (
              <Skeleton width="4em" height="1em" />
            ) : !pnl ? (
              t("common:notAvailable")
            ) : (
              <BreakdownValue
                breakdown={<LooperPnlBreakdown row={row} pnl={pnl} />}
              >
                <LooperPnlValue pnl={pnl} />
              </BreakdownValue>
            )}
          </Text>
        </Flex>
      }
    />
  )
}
