import {
  Skeleton,
  Text,
  ValueStats,
  ValueStatsBottomValue,
} from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { BreakdownValue } from "@/modules/strategies/looper/components/Shared/BreakdownValue"
import { LooperRealizedPnlBreakdown } from "@/modules/strategies/looper/components/Shared/LooperRealizedPnlBreakdown"
import { LooperTotalPnlBreakdown } from "@/modules/strategies/looper/components/Shared/LooperTotalPnlBreakdown"
import { useFormatPnl } from "@/modules/strategies/looper/hooks/useFormatPnl"
import { useLooperRewards } from "@/modules/strategies/looper/hooks/useLooperRewards"
import { pnlColor } from "@/modules/strategies/looper/utils/pnl"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"
import { type PnlSum } from "@/modules/strategies/looper/utils/totalPnl"

type LooperPositionTotalsProps = {
  row: LooperPositionRow
}

/** What the position paid besides its PnL, and the total once there is any. */
export const LooperPositionTotals: React.FC<LooperPositionTotalsProps> = ({
  row: { realized, rewards, total },
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const { prime } = useLooperRewards()
  const formatPnl = useFormatPnl()

  const { parts } = total
  // zero only when it's known to be
  const hasRealized = parts.realized.usd !== 0
  const hasRewards = parts.rewards.usd !== 0

  const stat = (
    label: string,
    { usd, isApprox, isLoading }: PnlSum,
    breakdown: React.ReactNode,
    bottom?: string,
  ) => (
    <ValueStats
      wrap
      size="small"
      font="secondary"
      label={label}
      customValue={
        <Text fs="p3" fw={500} lh={1} color={pnlColor(usd ?? 0)}>
          {isLoading ? (
            <Skeleton width="4em" height="1em" />
          ) : (
            <BreakdownValue breakdown={breakdown}>
              {usd === null
                ? t("common:notAvailable")
                : formatPnl(usd, "usd", isApprox)}
            </BreakdownValue>
          )}
        </Text>
      }
      customBottomLabel={
        bottom && <ValueStatsBottomValue>{bottom}</ValueStatsBottomValue>
      }
    />
  )

  return (
    <>
      {(hasRealized || hasRewards) &&
        stat(
          t("looper.positions.totalPnl"),
          total,
          <LooperTotalPnlBreakdown
            total={total}
            pnlLabel={t("looper.positions.pnl")}
          />,
          total.usd === null
            ? undefined
            : formatPnl(total.percent, "percent", total.isApprox),
        )}
      {hasRealized &&
        stat(
          t("looper.positions.realizedPnl"),
          parts.realized,
          realized && <LooperRealizedPnlBreakdown realized={realized} />,
        )}
      {hasRewards &&
        stat(
          t("looper.positions.rewards"),
          parts.rewards,
          rewards &&
            prime &&
            t("looper.positions.rewardsTooltip", { symbol: prime.symbol }),
          rewards && prime
            ? t("common:currency", {
                value: rewards.amount,
                symbol: prime.symbol,
              })
            : undefined,
        )}
    </>
  )
}
