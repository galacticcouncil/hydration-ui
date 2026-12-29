import {
  Chip,
  Flex,
  Skeleton,
  Stack,
  TableRowAction,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { AssetLogo } from "@/components/AssetLogo"
import { LooperClosedPositionDetailModal } from "@/modules/strategies/looper/components/Positions/LooperClosedPositionDetailModal"
import { BreakdownValue } from "@/modules/strategies/looper/components/Shared/BreakdownValue"
import { LooperClosedPnlBreakdown } from "@/modules/strategies/looper/components/Shared/LooperClosedPnlBreakdown"
import { useFormatPnl } from "@/modules/strategies/looper/hooks/useFormatPnl"
import { pnlColor } from "@/modules/strategies/looper/utils/pnl"
import { type ClosedLooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type LooperClosedPositionProps = {
  row: ClosedLooperPositionRow
}

export const LooperClosedPosition: React.FC<LooperClosedPositionProps> = ({
  row,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const formatPnl = useFormatPnl()
  const [isDetailOpen, setIsDetailOpen] = useState(false)
  const { side, collateral, debt, closedAt, result, isLoading, total } = row

  return (
    <Flex justify="space-between" align="center" gap={["base", "l"]}>
      <Flex align="center" gap="base">
        <AssetLogo
          id={[collateral.logoId, debt.logoId]}
          size="medium"
          collapsed
        />
        <Stack gap="xs">
          <Flex align="center" gap="s" wrap>
            <Text fs="p4" fw={500} lh={1} color={getToken("text.high")}>
              {collateral.symbol}/{debt.symbol}
            </Text>
            {side && (
              <Chip
                variant={side === "long" ? "green" : "red"}
                rounded
                size="extra-small"
              >
                {t(`looper.group.${side}`)}
              </Chip>
            )}
          </Flex>
          <Text as="div" fs="p6" lh={1} color={getToken("text.low")}>
            {isLoading ? (
              <Skeleton width="9em" height="1em" />
            ) : closedAt === null ? (
              t("looper.closed.unreadable")
            ) : (
              t("common:date.daytime", { value: new Date(closedAt) })
            )}
          </Text>
        </Stack>
      </Flex>
      <Flex align="center" gap={["base", "l"]}>
        <Stack gap="xs" align="flex-end">
          <Text
            as="div"
            fs="p4"
            fw={500}
            lh={1}
            color={pnlColor(total.usd ?? 0)}
          >
            {total.isLoading ? (
              <Skeleton width="4em" height="1em" />
            ) : (
              <span
                onClick={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                }}
              >
                <BreakdownValue
                  breakdown={
                    result && (
                      <LooperClosedPnlBreakdown row={row} result={result} />
                    )
                  }
                >
                  {total.usd === null
                    ? t("common:notAvailable")
                    : formatPnl(total.usd, "usd")}
                </BreakdownValue>
              </span>
            )}
          </Text>
          {total.usd !== null && (
            <Text fs="p6" lh={1} color={pnlColor(total.percent)}>
              {formatPnl(total.percent, "percent")}
            </Text>
          )}
        </Stack>
        <TableRowAction onClick={() => setIsDetailOpen(true)}>
          {t("common:details")}
        </TableRowAction>
        {isDetailOpen && (
          <LooperClosedPositionDetailModal
            row={row}
            onClose={() => setIsDetailOpen(false)}
          />
        )}
      </Flex>
    </Flex>
  )
}
