import {
  AnimatedValue,
  Chart,
  ChartTimeTooltipBody,
  chartTimeTooltipPlacement,
  Flex,
  Grid,
  Stack,
  Text,
  ValueStats,
  ValueStatsValue,
} from "@galacticcouncil/ui/components"
import { useTheme } from "@galacticcouncil/ui/theme"
import { getToken } from "@galacticcouncil/ui/utils"
import {
  areaY,
  defineChart,
  dot,
  lineY,
  ruleY,
  whenFocused,
} from "@tanstack/charts"
import { crosshair } from "@tanstack/charts/crosshair"
import { decorative } from "@tanstack/charts/mark/decorative"
import { scaleLinear } from "@tanstack/charts/scales/linear"
import { tooltip } from "@tanstack/charts/tooltip"
import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { formatUnits } from "viem"

import { ChartState } from "@/components/ChartState"
import { ChartTimeRange } from "@/components/ChartTimeRange/ChartTimeRange"
import { BreakdownValue } from "@/modules/strategies/looper/components/Shared/BreakdownValue"
import { LooperPnlBreakdown } from "@/modules/strategies/looper/components/Shared/LooperPnlBreakdown"
import { useFormatPnl } from "@/modules/strategies/looper/hooks/useFormatPnl"
import {
  usePositionPnlHistory,
  usePositionPrincipalHistories,
} from "@/modules/strategies/looper/hooks/usePositionPnlHistory"
import { pnlColor, type PnlUnit } from "@/modules/strategies/looper/utils/pnl"
import {
  getPnlChartPaint,
  getPnlFigures,
  PNL_RANGE_MS,
  type PnlRange,
  selectPnlRange,
  toCost,
  toCostSteps,
  toPnlChartSeries,
} from "@/modules/strategies/looper/utils/pnlHistory"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

const CHART_HEIGHT = [200, 260]
const STROKE_WIDTH = 2
const DOT_RADIUS = 5
const CHART_MARGIN = { top: 40, right: 8, bottom: 8, left: 8 }
const VALUE_ANIMATION_MS = 250

const RANGES = Object.keys(PNL_RANGE_MS) as PnlRange[]

export type LooperPnlHistoryProps = {
  row: LooperPositionRow
  unit: PnlUnit
  // the chart measures itself once, so it waits until its modal has scaled in
  isReady: boolean
}

export const LooperPnlHistory: React.FC<LooperPnlHistoryProps> = ({
  row,
  unit,
  isReady,
}) => {
  const { position, collateral, collateralPriceUsd } = row
  const { t } = useTranslation(["strategies", "common"])
  const formatPnl = useFormatPnl()
  const { themeProps } = useTheme()
  const [range, setRange] = useState<PnlRange>("week")
  // ms
  const [focusedTime, setFocusedTime] = useState<number | null>(null)
  const history = usePositionPnlHistory(position)

  const [principalHistory] = usePositionPrincipalHistories([position])
  const principalChanges = principalHistory?.data
  const costs = useMemo(
    () => principalChanges && toCostSteps(principalChanges),
    [principalChanges],
  )
  const isCostPending = !!principalHistory?.isPending

  const creation = history.data?.creationTimestamp
  const age = creation === undefined ? 0 : Date.now() - creation * 1000
  const ranges = RANGES.filter((_, i) => {
    const shorter = RANGES[i - 1]
    return !shorter || PNL_RANGE_MS[shorter] < age
  })

  const series = useMemo(
    () =>
      costs
        ? toPnlChartSeries({
            points: history.data?.points ?? [],
            costs,
            decimals: collateral.decimals,
            now: Date.now(),
            live: {
              nav: position.nav,
              principal: position.principal,
              priceUsd: collateralPriceUsd,
            },
          })
        : [],
    [
      history.data,
      costs,
      collateral.decimals,
      position.nav,
      position.principal,
      collateralPriceUsd,
    ],
  )

  const points = useMemo(
    () =>
      selectPnlRange(series, range).map((point) => ({
        time: point.time,
        value: point[unit],
      })),
    [series, range, unit],
  )

  const gainColor = themeProps.accents.success.emphasis
  const lossColor = themeProps.accents.danger.emphasis
  const guideColor = themeProps.text.low
  const dotStroke = themeProps.surfaces.themeBasePalette.surfaceHigh

  const definition = useMemo(() => {
    const colorOf = (value: number) => (value < 0 ? lossColor : gainColor)
    const paint = getPnlChartPaint(points.map(({ value }) => value))
    const dotOptions = {
      x: "time",
      y: "value",
      r: DOT_RADIUS,
      stroke: dotStroke,
      strokeWidth: STROKE_WIDTH,
    } as const

    return defineChart({
      focusRing: false,
      margin: CHART_MARGIN,
      gradients: [
        {
          id: "pnl-line",
          y1: 0,
          y2: 1,
          stops: [
            { offset: paint.lineSplit, color: gainColor },
            { offset: paint.lineSplit, color: lossColor },
          ],
        },
        {
          id: "pnl-area",
          y1: 0,
          y2: 1,
          stops: [
            { offset: 0, color: gainColor, opacity: paint.aboveOpacity },
            { offset: paint.areaSplit, color: gainColor, opacity: 0 },
            { offset: paint.areaSplit, color: lossColor, opacity: 0 },
            { offset: 1, color: lossColor, opacity: paint.belowOpacity },
          ],
        },
      ],
      marks: [
        decorative(
          areaY(points, {
            x: "time",
            y1: paint.baseline,
            y2: "value",
            fill: "url(#pnl-area)",
            fillOpacity: 1,
          }),
        ),
        decorative(
          ruleY(paint.baseline === 0 ? [0] : [], {
            stroke: guideColor,
            strokeDasharray: "4 4",
          }),
        ),
        lineY(points, {
          x: "time",
          y: "value",
          stroke:
            paint.lineSplit === 1
              ? gainColor
              : paint.lineSplit === 0
                ? lossColor
                : "url(#pnl-line)",
          strokeWidth: STROKE_WIDTH,
        }),
        crosshair({ x: { stroke: guideColor }, y: false }),
        decorative(
          dot(points.slice(-1), {
            ...dotOptions,
            fill: colorOf(points.at(-1)?.value ?? 0),
          }),
        ),
        // a dot mark takes a single fill, so one per colour
        ...[gainColor, lossColor].map((fill) =>
          whenFocused(
            dot(
              points.filter(({ value }) => colorOf(value) === fill),
              { ...dotOptions, fill },
            ),
            { match: "x" },
          ),
        ),
      ],
      x: { scale: scaleLinear, axis: false },
      y: { scale: scaleLinear, axis: false },
      focus: "group-x",
      maxFocusDistance: Infinity,
      tooltip: {
        use: tooltip,
        ...chartTimeTooltipPlacement("top"),
        anchor: { x: "value", y: "plot-top" },
      },
    })
  }, [points, gainColor, lossColor, guideColor, dotStroke])

  const isLoading = history.isPending || isCostPending
  const isError = history.isError || (!isCostPending && !principalChanges)

  const { isPast, pnl, netValue, costBasis, exitCost } = getPnlFigures({
    row,
    principal: Number(formatUnits(position.principal, collateral.decimals)),
    costUsd: costs ? toCost(costs.at(-1), collateral.decimals) : null,
    focused: series.find(({ time }) => time === focusedTime),
  })
  const otherUnit = unit === "usd" ? "percent" : "usd"
  const formatUsd = (value: number) => t("common:currency", { value })
  const figures = [
    { label: t("looper.positions.netValue"), figure: netValue },
    {
      label: t("looper.pnlHistory.costBasis"),
      figure: costBasis,
      isLoading: isCostPending,
    },
    {
      label:
        exitCost && exitCost.usd < 0
          ? t("looper.withdraw.exitGain")
          : t("looper.withdraw.exitCost"),
      figure: exitCost,
    },
  ]

  return (
    <Stack gap="xl">
      {/* two columns even on desktop: four are too narrow for five-digit amounts */}
      <Grid columns={2} columnGap="xl" rowGap="l">
        <ValueStats
          wrap
          size="medium"
          label={
            isPast
              ? t("looper.pnlHistory.beforeExitCost")
              : t("looper.positions.pnl")
          }
          isLoading={isCostPending}
          value={t("common:notAvailable")}
          customValue={
            pnl && (
              <ValueStatsValue
                size="medium"
                sx={{ color: pnlColor(pnl[unit]) }}
              >
                <BreakdownValue
                  font="primary"
                  // it splits today's PnL, not a past point's
                  breakdown={
                    !isPast && <LooperPnlBreakdown row={row} pnl={pnl} />
                  }
                >
                  <AnimatedValue
                    value={pnl[unit]}
                    format={(value) => formatPnl(value, unit, pnl.isApprox)}
                    duration={VALUE_ANIMATION_MS}
                  />
                </BreakdownValue>
              </ValueStatsValue>
            )
          }
          bottomLabel={
            pnl ? formatPnl(pnl[otherUnit], otherUnit, pnl.isApprox) : undefined
          }
        />
        {figures.map(({ label, figure, isLoading }) => (
          <ValueStats
            key={label}
            wrap
            size="medium"
            label={label}
            isLoading={isLoading}
            value={t("common:notAvailable")}
            customValue={
              figure && (
                <ValueStatsValue size="medium">
                  <AnimatedValue
                    value={Math.abs(figure.usd)}
                    format={formatUsd}
                    duration={VALUE_ANIMATION_MS}
                  />
                </ValueStatsValue>
              )
            }
            bottomLabel={
              figure
                ? t("common:currency", {
                    value: Math.abs(figure.amount),
                    symbol: collateral.symbol,
                  })
                : undefined
            }
          />
        ))}
      </Grid>
      <Stack>
        {ranges.length > 1 && (
          <Flex justify="flex-end">
            <ChartTimeRange
              options={ranges.map((key) => ({
                key,
                label: t(`looper.pnlHistory.range.${key}`),
              }))}
              selectedOption={range}
              onSelect={({ key }) => setRange(key)}
            />
          </Flex>
        )}
        <ChartState
          sx={{ height: CHART_HEIGHT }}
          isLoading={isLoading || !isReady}
          isError={isError}
          errorMessage={t("looper.pnlHistory.error")}
          isEmpty={!series.length}
        >
          <Chart
            definition={definition}
            ariaLabel={t("looper.pnlHistory.chartLabel")}
            height={CHART_HEIGHT}
            onFocusChange={(point) =>
              setFocusedTime(point ? Number(point.xValue) : null)
            }
            renderTooltipBody={({ points }) => (
              <ChartTimeTooltipBody points={points} />
            )}
          />
        </ChartState>
      </Stack>
      <Text fs="p6" color={getToken("text.low")}>
        {t("looper.pnlHistory.definition")}
      </Text>
    </Stack>
  )
}
