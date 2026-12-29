import {
  Button,
  Paper,
  PositionCard,
  Skeleton,
  Text,
  ValueStats,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { AssetLogo } from "@/components/AssetLogo"
import { LooperClosedPositionDetailModal } from "@/modules/strategies/looper/components/Positions/LooperClosedPositionDetailModal"
import {
  POSITION_ROW_BREAKPOINT,
  POSITION_ROW_COLUMNS,
  SPositionHeader,
  SPositionValue,
  SStats,
} from "@/modules/strategies/looper/components/Positions/LooperPairPositions.styled"
import { BreakdownValue } from "@/modules/strategies/looper/components/Shared/BreakdownValue"
import { LooperClosedPnlBreakdown } from "@/modules/strategies/looper/components/Shared/LooperClosedPnlBreakdown"
import { LooperLeverageChip } from "@/modules/strategies/looper/components/Shared/LooperLeverageChip"
import { LooperPayoutBreakdown } from "@/modules/strategies/looper/components/Shared/LooperPayoutBreakdown"
import { LooperPnlValue } from "@/modules/strategies/looper/components/Shared/LooperPnlValue"
import {
  type ClosedLooperPositionRow,
  getPayouts,
} from "@/modules/strategies/looper/utils/positions"

type LooperClosedPositionCardProps = {
  row: ClosedLooperPositionRow
}

export const LooperClosedPositionCard: React.FC<
  LooperClosedPositionCardProps
> = ({ row }) => {
  const { t } = useTranslation(["strategies", "common"])
  const { collateral, debt, closedAt, result, total } = row
  const { usd, percent, isApprox } = total
  const payouts = getPayouts(row)
  const [isDetailOpen, setIsDetailOpen] = useState(false)
  const openDetail = () => setIsDetailOpen(true)

  return (
    <Paper bg="dim" shadow={false} borderRadius="m" hoverable>
      <SPositionHeader
        role="button"
        tabIndex={0}
        aria-haspopup="dialog"
        onClick={openDetail}
        onKeyDown={(e) => {
          if (e.key !== "Enter" && e.key !== " ") return
          e.preventDefault()
          openDetail()
        }}
      >
        <PositionCard
          logo={
            <AssetLogo
              id={[collateral.logoId, debt.logoId]}
              size="medium"
              collapsed
            />
          }
          symbol={
            <SPositionValue>
              <Text fs="p4" fw={500} lh={1} color={getToken("text.high")}>
                {collateral.symbol}/{debt.symbol}
              </Text>
              <LooperLeverageChip row={row} />
              <Text as="div" fs="p6" lh={1} color={getToken("text.low")}>
                {row.isLoading ? (
                  <Skeleton width="9em" height="1em" />
                ) : closedAt === null ? (
                  t("looper.closed.unreadable")
                ) : (
                  t("common:date.daytime", { value: new Date(closedAt) })
                )}
              </Text>
            </SPositionValue>
          }
          columns={1}
          breakpoint={POSITION_ROW_BREAKPOINT}
          rowColumns={POSITION_ROW_COLUMNS}
          stats={
            <SStats>
              <ValueStats
                wrap
                size="small"
                font="secondary"
                label={t("looper.positions.pnl")}
                customValue={
                  <Text
                    as="div"
                    fs="p3"
                    fw={500}
                    lh={1}
                    whiteSpace="nowrap"
                    width="fit-content"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {total.isLoading ? (
                      <Skeleton width="4em" height="1em" />
                    ) : (
                      <BreakdownValue
                        breakdown={
                          result && (
                            <LooperClosedPnlBreakdown
                              row={row}
                              result={result}
                            />
                          )
                        }
                      >
                        {usd === null ? (
                          t("common:notAvailable")
                        ) : (
                          <LooperPnlValue pnl={{ usd, percent, isApprox }} />
                        )}
                      </BreakdownValue>
                    )}
                  </Text>
                }
              />
              <ValueStats
                wrap
                size="small"
                font="secondary"
                label={t("looper.closed.payout")}
                customValue={
                  <Text
                    as="div"
                    fs="p3"
                    fw={500}
                    lh={1}
                    whiteSpace="nowrap"
                    width="fit-content"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {row.isLoading ? (
                      <Skeleton width="4em" height="1em" />
                    ) : result ? (
                      <BreakdownValue
                        breakdown={
                          payouts.length > 0 && (
                            <LooperPayoutBreakdown payouts={payouts} />
                          )
                        }
                      >
                        {t("common:currency", { value: result.paid.usd })}
                      </BreakdownValue>
                    ) : (
                      t("common:notAvailable")
                    )}
                  </Text>
                }
              />
            </SStats>
          }
          cta={
            <Button variant="tertiary" size="small" onClick={openDetail}>
              {t("common:details")}
            </Button>
          }
        />
      </SPositionHeader>
      {isDetailOpen && (
        <LooperClosedPositionDetailModal
          row={row}
          onClose={() => setIsDetailOpen(false)}
        />
      )}
    </Paper>
  )
}
