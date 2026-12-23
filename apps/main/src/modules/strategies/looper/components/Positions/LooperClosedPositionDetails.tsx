import { Box, Stack, Text } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { SDetails } from "@/modules/strategies/looper/components/Positions/LooperPairPositions.styled"
import { LooperPositionOrigin } from "@/modules/strategies/looper/components/Positions/LooperPositionOrigin"
import { BreakdownValue } from "@/modules/strategies/looper/components/Shared/BreakdownValue"
import { LooperClosedPnlBreakdown } from "@/modules/strategies/looper/components/Shared/LooperClosedPnlBreakdown"
import { LooperDetailStat } from "@/modules/strategies/looper/components/Shared/LooperDetailStat"
import { useFormatPnl } from "@/modules/strategies/looper/hooks/useFormatPnl"
import { pnlColor } from "@/modules/strategies/looper/utils/pnl"
import { type ClosedLooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type LooperClosedPositionDetailsProps = {
  row: ClosedLooperPositionRow
}

export const LooperClosedPositionDetails: React.FC<
  LooperClosedPositionDetailsProps
> = ({ row }) => {
  const { t } = useTranslation(["strategies", "common"])
  const formatPnl = useFormatPnl()
  const { collateral, debt, result, total, isLoading } = row
  const notAvailable = t("common:notAvailable")
  const payouts = result
    ? [
        { ...result.paid.collateral, symbol: collateral.symbol },
        { ...result.paid.debt, symbol: debt.symbol },
      ].filter(({ amount }) => amount > 0)
    : []

  return (
    <SDetails>
      <div>
        <Box sx={{ gridColumn: "1 / -1" }}>
          <LooperDetailStat
            label={
              total.parts.rewards.usd
                ? t("looper.positions.totalPnl")
                : t("looper.positions.realizedPnl")
            }
            value={
              <Text as="span" color={pnlColor(total.usd ?? 0)}>
                <BreakdownValue
                  breakdown={
                    result && (
                      <LooperClosedPnlBreakdown row={row} result={result} />
                    )
                  }
                >
                  {total.usd === null
                    ? notAvailable
                    : formatPnl(total.usd, "usd")}
                </BreakdownValue>
              </Text>
            }
            bottom={
              total.usd === null
                ? undefined
                : formatPnl(total.percent, "percent")
            }
            isLoading={total.isLoading}
          />
        </Box>
        <LooperDetailStat
          label={t("looper.positions.deposited")}
          value={
            result
              ? t("common:currency", {
                  value: result.deposited.amount,
                  symbol: collateral.symbol,
                })
              : notAvailable
          }
          bottom={
            result && t("common:currency", { value: result.deposited.usd })
          }
          isLoading={isLoading}
        />
        <LooperDetailStat
          label={t("looper.positionPage.payout")}
          value={
            payouts.length ? (
              <Stack gap="xs">
                {payouts.map(({ amount, symbol }) => (
                  <span key={symbol}>
                    {t("common:currency", { value: amount, symbol })}
                  </span>
                ))}
              </Stack>
            ) : (
              notAvailable
            )
          }
          bottom={result && t("common:currency", { value: result.paid.usd })}
          isLoading={isLoading}
        />
        <LooperPositionOrigin
          position={row.position}
          close={{
            at: row.closedAt,
            block: row.steps.at(-1)?.block,
            isLoading,
          }}
        />
      </div>
    </SDetails>
  )
}
