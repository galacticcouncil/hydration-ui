import { Chart, Flex, Separator, Stack } from "@galacticcouncil/ui/components"
import { useTheme } from "@galacticcouncil/ui/theme"
import {
  areaY,
  defineChart,
  dot,
  lineY,
  ruleY,
  text,
  whenFocused,
} from "@tanstack/charts"
import { decorative } from "@tanstack/charts/mark/decorative"
import { scaleLinear } from "@tanstack/charts/scales/linear"
import { tooltip } from "@tanstack/charts/tooltip"
import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"

import { ChartState } from "@/components/ChartState"
import { ChartTimeRange } from "@/components/ChartTimeRange/ChartTimeRange"
import { LooperPnlHistoryTooltip } from "@/modules/strategies/looper/components/Positions/LooperPnlHistoryTooltip"
import {
  type CostChange,
  getPnlChartPaint,
  mergeCloseChanges,
  PNL_RANGE_MS,
  type PnlRange,
  selectPnlRange,
} from "@/modules/strategies/looper/utils/pnlHistory"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

const CHART_HEIGHT = [200, 260]
const STROKE_WIDTH = 2
const DOT_RADIUS = 5
const MARKER_RADIUS = 8
const CHART_MARGIN = { top: 10, right: 10, bottom: 10, left: 10 }
const TOOLTIP_OFFSET = 16

const RANGES = Object.keys(PNL_RANGE_MS) as PnlRange[]

type LooperPnlChartProps = {
  // time in ms
  series: { time: number; value: number; change?: CostChange }[]
  // ms
  age: number
  collateral: LooperPositionRow["collateral"]
  ariaLabel: string
  isLoading: boolean
  isError: boolean
  isEmpty: boolean
  emptyMessage?: string
  isSectioned?: boolean
  // ms
  onFocusTime: (time: number | null) => void
  children?: React.ReactNode
}

export const LooperPnlChart: React.FC<LooperPnlChartProps> = ({
  series,
  age,
  collateral,
  ariaLabel,
  isLoading,
  isError,
  isEmpty,
  emptyMessage,
  isSectioned = false,
  onFocusTime,
  children,
}) => {
  const { t } = useTranslation("strategies")
  const { themeProps } = useTheme()
  const [range, setRange] = useState<PnlRange>("week")
  const isAgePending = isLoading && age === 0
  const ranges = RANGES.filter((_, i) => {
    const shorter = RANGES[i - 1]
    return isAgePending || !shorter || PNL_RANGE_MS[shorter] < age
  })
  const hasRanges = ranges.length > 1
  const hasControls = !!children || hasRanges

  const points = useMemo(
    () =>
      mergeCloseChanges(selectPnlRange(series, range)).map(
        ({ time, value, changes }) => ({ time, value, changes }),
      ),
    [series, range],
  )

  const gainColor = themeProps.accents.success.emphasis
  const lossColor = themeProps.accents.danger.secondary
  const guideColor = themeProps.text.low
  const dotStroke = themeProps.surfaces.themeBasePalette.surfaceHigh
  const markerColor = themeProps.text.high

  const definition = useMemo(() => {
    const colorOf = (value: number) => (value < 0 ? lossColor : gainColor)
    const paint = getPnlChartPaint(points.map(({ value }) => value))
    const markers = points.filter(({ changes }) => changes.length)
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
              points.filter(
                ({ value, changes }) =>
                  !changes.length && colorOf(value) === fill,
              ),
              { ...dotOptions, fill },
            ),
            { match: "x" },
          ),
        ),
        // last, so that hovering anywhere on a marker focuses it over the line; one
        // by one, so that a marker covers the sign of another under it
        ...markers.flatMap((point) => [
          dot([point], {
            ...dotOptions,
            r: MARKER_RADIUS,
            fill: markerColor,
          }),
          decorative(
            text([point], {
              x: "time",
              y: "value",
              text: ({ changes: [first, ...others] }) =>
                others.length
                  ? others.length + 1
                  : first?.kind === "deposit"
                    ? "+"
                    : "−",
              fill: dotStroke,
              // a digit is taller than a sign, and sits higher
              fontSize: point.changes.length > 1 ? 11 : 14,
              dy: point.changes.length > 1 ? 1 : 0,
              fontWeight: 600,
            }),
          ),
        ]),
      ],
      x: { scale: scaleLinear, axis: false },
      y: { scale: scaleLinear, axis: false },
      focus: "group-x",
      maxFocusDistance: Infinity,
      tooltip: {
        use: tooltip,
        sticky: false,
        placement: ["right", "left", "top", "bottom"],
        offset: TOOLTIP_OFFSET,
      },
    })
  }, [points, gainColor, lossColor, guideColor, dotStroke, markerColor])

  return (
    <Stack>
      {hasControls && (
        <>
          <Flex
            align="center"
            gap="m"
            wrap
            px={isSectioned ? "l" : 0}
            py={isSectioned ? "s" : 0}
          >
            {children}
            {hasRanges && (
              <Flex
                ml="auto"
                sx={{ visibility: isLoading ? "hidden" : "visible" }}
              >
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
          </Flex>
          {isSectioned && <Separator />}
        </>
      )}
      <ChartState
        sx={{ height: CHART_HEIGHT }}
        isLoading={isLoading}
        isError={isError}
        errorMessage={t("looper.pnlHistory.error")}
        isEmpty={isEmpty}
        emptyMessage={emptyMessage}
      >
        <Chart
          definition={definition}
          ariaLabel={ariaLabel}
          height={CHART_HEIGHT}
          onFocusChange={(point) =>
            onFocusTime(point ? Number(point.xValue) : null)
          }
          renderTooltipBody={({ points: [point] }) =>
            point && (
              <LooperPnlHistoryTooltip
                time={point.datum.time}
                changes={point.datum.changes}
                collateral={collateral}
              />
            )
          }
        />
      </ChartState>
    </Stack>
  )
}
