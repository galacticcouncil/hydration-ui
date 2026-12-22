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

import { ChartState } from "@/components/ChartState"
import { ChartTimeRange } from "@/components/ChartTimeRange/ChartTimeRange"
import { BreakdownValue } from "@/modules/strategies/looper/components/Shared/BreakdownValue"
import { LooperPnlBreakdown } from "@/modules/strategies/looper/components/Shared/LooperPnlBreakdown"
import {
  findLoopGroup,
  isNamedGroup,
} from "@/modules/strategies/looper/config/pairs"
import {
  usePositionCostBases,
  usePositionPnlHistory,
} from "@/modules/strategies/looper/hooks/usePositionPnlHistory"
import {
  flattenDustPnl,
  pnlColor,
  type PnlUnit,
  toShownPnl,
} from "@/modules/strategies/looper/utils/pnl"
import {
  getPnlChartPaint,
  PNL_RANGE_MS,
  type PnlRange,
  selectPnlRange,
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
  const { pair, position, closeValue, collateral, collateralPriceUsd } = row
  const { t } = useTranslation(["strategies", "common"])
  const { themeProps } = useTheme()
  const [range, setRange] = useState<PnlRange>("week")
  // ms
  const [focusedTime, setFocusedTime] = useState<number | null>(null)
  const history = usePositionPnlHistory(position)

  const group = findLoopGroup(pair.collateralAssetId, pair.debtAssetId)
  const isShort = isNamedGroup(group) && group.name === "short"
  // offered only on directional trades, whose cost counts in USD
  const [costBasis] = usePositionCostBases(
    [{ position, unit: "usd" }],
    !isShort,
  )
  const costs = isShort ? null : costBasis?.data
  const isCostPending = !isShort && !!costBasis?.isPending

  const creation = history.data?.creationTimestamp
  const age = creation === undefined ? 0 : Date.now() - creation * 1000
  const ranges = RANGES.filter((_, i) => {
    const shorter = RANGES[i - 1]
    return !shorter || PNL_RANGE_MS[shorter] < age
  })

  const series = useMemo(
    () =>
      costs !== undefined
        ? toPnlChartSeries({
            points: history.data?.points ?? [],
            costs,
            decimals: collateral.decimals,
            now: Date.now(),
            live: {
              nav: position.nav,
              principal: position.principal,
              priceUsd: collateralPriceUsd,
              closeValue,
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
      closeValue,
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
  const isError = history.isError || !!costBasis?.isError
  const formatUsd = (value: number) => t("common:currency", { value })
  const formatAmount = (value: number) =>
    t("common:currency", { value, symbol: collateral.symbol })

  const point = series.find(({ time }) => time === focusedTime) ?? series.at(-1)
  const shown = point && flattenDustPnl(point)
  const formatPnl = (value: number, inUnit: PnlUnit) =>
    t(
      inUnit === "usd" ? "common:currency" : "common:percent",
      toShownPnl(value),
    )
  const otherUnit = unit === "usd" ? "percent" : "usd"
  const amounts = [
    {
      label: t("looper.positions.netValue"),
      value: shown?.nav,
      usd: shown?.navUsd,
    },
    {
      label: t("looper.pnlHistory.costBasis"),
      value: shown?.principal,
      usd: shown?.principalUsd,
    },
  ]

  return (
    <Stack gap="xl">
      <Grid columnTemplate="repeat(3, 1fr)" columnGap="xl" rowGap="base">
        <ValueStats
          wrap
          size="medium"
          label={t("looper.positions.pnl")}
          isLoading={isCostPending}
          value={t("common:notAvailable")}
          customValue={
            shown && (
              <ValueStatsValue
                size="medium"
                sx={{ color: pnlColor(shown[unit]) }}
              >
                <BreakdownValue
                  font="primary"
                  breakdown={
                    row.pnl && <LooperPnlBreakdown row={row} pnl={row.pnl} />
                  }
                >
                  <AnimatedValue
                    value={shown[unit]}
                    format={(value) => formatPnl(value, unit)}
                    duration={VALUE_ANIMATION_MS}
                  />
                </BreakdownValue>
              </ValueStatsValue>
            )
          }
          bottomLabel={shown && formatPnl(shown[otherUnit], otherUnit)}
        />
        {amounts.map(({ label, value, usd }) => (
          <ValueStats
            key={label}
            wrap
            size="medium"
            label={label}
            isLoading={isCostPending}
            value={t("common:notAvailable")}
            customValue={
              usd === undefined ? undefined : (
                <ValueStatsValue size="medium">
                  <AnimatedValue
                    value={usd}
                    format={formatUsd}
                    duration={VALUE_ANIMATION_MS}
                  />
                </ValueStatsValue>
              )
            }
            bottomLabel={value === undefined ? undefined : formatAmount(value)}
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
        {t(
          isShort
            ? "looper.pnlHistory.definitionShort"
            : "looper.pnlHistory.definition",
        )}
      </Text>
    </Stack>
  )
}
