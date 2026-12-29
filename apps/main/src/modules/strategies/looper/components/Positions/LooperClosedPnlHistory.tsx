import { Separator, Stack, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"

import { LooperPnlChart } from "@/modules/strategies/looper/components/Positions/LooperPnlChart"
import { LooperPnlFigures } from "@/modules/strategies/looper/components/Positions/LooperPnlFigures"
import { useFormatPnl } from "@/modules/strategies/looper/hooks/useFormatPnl"
import { usePositionPnlHistory } from "@/modules/strategies/looper/hooks/usePositionPnlHistory"
import { flattenDustPnl, pnlColor } from "@/modules/strategies/looper/utils/pnl"
import {
  toClosedPnlChartSeries,
  toCostSteps,
} from "@/modules/strategies/looper/utils/pnlHistory"
import { type ClosedLooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type LooperClosedPnlHistoryProps = {
  row: ClosedLooperPositionRow
  isReady?: boolean
  isSectioned?: boolean
}

export const LooperClosedPnlHistory: React.FC<LooperClosedPnlHistoryProps> = ({
  row: {
    position,
    steps,
    collateral,
    debt,
    closedAt,
    isLoading: isCloseLoading,
  },
  isReady = true,
  isSectioned = false,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const formatPnl = useFormatPnl()
  // ms
  const [focusedTime, setFocusedTime] = useState<number | null>(null)
  const until = steps.at(-1)?.block
  const history = usePositionPnlHistory(position, {
    until,
    enabled: until !== undefined,
  })

  const series = useMemo(
    () =>
      toClosedPnlChartSeries({
        points: history.data?.points ?? [],
        changes: steps,
        costs: toCostSteps(steps, "usd", {
          collateral: collateral.decimals,
          debt: debt.decimals,
        }),
        decimals: collateral.decimals,
      }).map((point) => ({ ...point, value: point.usd })),
    [history.data, steps, collateral.decimals, debt.decimals],
  )

  const creation = history.data?.creationTimestamp ?? steps[0]?.time
  const shown = series.find(({ time }) => time === focusedTime) ?? series.at(-1)
  const pnl = shown && flattenDustPnl(shown)

  return (
    <Stack gap={isSectioned ? 0 : "xl"}>
      <LooperPnlFigures
        view={{
          label: t("looper.positions.pnl"),
          result: pnl
            ? {
                value: pnl.usd,
                color: pnlColor(pnl.usd),
                format: (value) => formatPnl(value, "usd"),
                bottom: formatPnl(pnl.percent, "percent"),
              }
            : null,
          netValue: shown ? { value: shown.navUsd, amount: shown.nav } : null,
          costBasis: shown
            ? { value: shown.principalUsd, amount: shown.principal }
            : null,
          format: (value) => t("common:currency", { value }),
        }}
        mode="usd"
        collateralSymbol={collateral.symbol}
        isCostLoading={isCloseLoading}
        isNetValueLoading={isCloseLoading}
        isSectioned={isSectioned}
      />
      {isSectioned && <Separator />}
      <LooperPnlChart
        series={series}
        age={
          creation === undefined || closedAt === null
            ? 0
            : closedAt - creation * 1000
        }
        collateral={collateral}
        ariaLabel={t("looper.pnlHistory.chartLabel")}
        isLoading={isCloseLoading || history.isLoading || !isReady}
        isSectioned={isSectioned}
        isError={history.isError || until === undefined}
        isEmpty={series.length < 2}
        onFocusTime={setFocusedTime}
      />
      <Text fs="p6" color={getToken("text.low")} p={isSectioned ? "l" : 0}>
        {t("looper.pnlHistory.definitionClosed")}
      </Text>
    </Stack>
  )
}
