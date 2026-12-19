import {
  AnimatedValue,
  Chart,
  ChartTimeRange,
  ChartTimeTooltipBody,
  chartTimeTooltipPlacement,
  Chip,
  Flex,
  Grid,
  Modal,
  ModalBody,
  ModalHeader,
  Stack,
  Text,
  ValueStats,
  ValueStatsValue,
} from "@galacticcouncil/ui/components"
import { useTheme } from "@galacticcouncil/ui/theme"
import { getToken, pxToRem } from "@galacticcouncil/ui/utils"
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
import { useCallback, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { formatUnits } from "viem"

import { AssetLogo } from "@/components/AssetLogo"
import { ChartState } from "@/components/ChartState"
import { WAD_DECIMALS } from "@/modules/strategies/multiply/config/constants"
import {
  findLoopGroup,
  isNamedGroup,
  type MultiplyPair,
} from "@/modules/strategies/multiply/config/pairs"
import { type MultiplyPosition } from "@/modules/strategies/multiply/hooks/useMultiplyPositions"
import {
  usePositionCostBases,
  usePositionPnlHistory,
} from "@/modules/strategies/multiply/hooks/usePositionPnlHistory"
import {
  pnlColor,
  type PnlUnit,
  toShownPnl,
} from "@/modules/strategies/multiply/utils/pnl"
import {
  getPnlChartPaint,
  PNL_RANGE_MS,
  type PnlRange,
  selectPnlRange,
  toPnlChartSeries,
} from "@/modules/strategies/multiply/utils/pnlHistory"
import { getShownLeverage } from "@/modules/strategies/multiply/utils/trade"

const CHART_HEIGHT = [200, 260]
const STROKE_WIDTH = 2
const DOT_RADIUS = 5
// keeps the dots whole at the edges of the plot, with room above for the time
const CHART_MARGIN = { top: 40, right: 8, bottom: 8, left: 8 }
// minimums hold the stats still while the values before them change length
const STAT_COLUMNS = [
  "repeat(2, auto)",
  `minmax(${pxToRem(150)}, auto) minmax(${pxToRem(200)}, auto) auto`,
]
// short enough to keep up with a moving cursor
const VALUE_ANIMATION_MS = 250

const RANGES = Object.keys(PNL_RANGE_MS) as PnlRange[]

export type MultiplyPnlHistoryModalProps = {
  title: string
  pair: MultiplyPair
  position: MultiplyPosition
  collateral: { symbol: string; decimals: number; logoId: string }
  debt: { symbol: string; logoId: string }
  collateralPriceUsd: number
  unit: PnlUnit
  onClose: () => void
}

/** A position's PnL over its last day, week or month, in the card's unit. */
export const MultiplyPnlHistoryModal: React.FC<
  MultiplyPnlHistoryModalProps
> = ({
  title,
  pair,
  position,
  collateral,
  debt,
  collateralPriceUsd,
  unit,
  onClose,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const { themeProps } = useTheme()
  const [range, setRange] = useState<PnlRange>("week")
  // the time under the cursor, ms
  const [focusedTime, setFocusedTime] = useState<number | null>(null)

  // the chart measures itself once, so it has to wait until the modal has
  // finished scaling in
  const [isModalOpen, setIsModalOpen] = useState(false)
  const modalRef = useCallback((modal: HTMLDivElement | null) => {
    if (!modal) return
    Promise.allSettled(
      modal.getAnimations().map(({ finished }) => finished),
    ).then(() => setIsModalOpen(true))
  }, [])
  const history = usePositionPnlHistory(position)

  const group = findLoopGroup(pair.collateralAssetId, pair.debtAssetId)
  // a short's collateral is a stablecoin: no deposit prices to look up
  const isShort = isNamedGroup(group) && group.name === "short"
  const [costBasis] = usePositionCostBases([position], !isShort)
  const costs = isShort ? null : costBasis?.data
  const isCostPending = !isShort && !!costBasis?.isPending

  const creation = history.data?.creationTimestamp
  const age = creation === undefined ? 0 : Date.now() - creation * 1000
  // a range shows once the one before it no longer holds the whole position
  const ranges = RANGES.filter((_, i) => {
    const shorter = RANGES[i - 1]
    return !shorter || PNL_RANGE_MS[shorter] < age
  })

  // ends on the live point, which needs no history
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
      // a young position has few points, far apart: no dead zones between them
      maxFocusDistance: Infinity,
      tooltip: {
        use: tooltip,
        ...chartTimeTooltipPlacement("top"),
        // above the crosshair, which snaps to a point, not under the cursor
        anchor: { x: "value", y: "plot-top" },
      },
    })
  }, [points, gainColor, lossColor, guideColor, dotStroke])

  const isLoading = history.isPending || isCostPending
  const isError = history.isError || !!costBasis?.isError
  const formatUsd = (value: number) => t("common:currency", { value })
  const formatAmount = (value: number) =>
    t("common:currency", { value, symbol: collateral.symbol })

  // the point under the cursor, or else the card's live figures
  const shown = series.find(({ time }) => time === focusedTime) ?? series.at(-1)
  const formatPnl = (value: number, inUnit: PnlUnit) =>
    t(
      inUnit === "usd" ? "common:currency" : "common:percent",
      toShownPnl(value),
    )
  const otherUnit = unit === "usd" ? "percent" : "usd"
  const amounts = [
    {
      label: t("multiply.positions.netValue"),
      value: shown?.nav,
      usd: shown?.navUsd,
    },
    {
      label: t("multiply.pnlHistory.costBasis"),
      value: shown?.principal,
      usd: shown?.principalUsd,
    },
  ]

  return (
    <Modal
      ref={modalRef}
      open
      onOpenChange={onClose}
      centered
      contentWidth={pxToRem(800)}
    >
      <ModalHeader
        title={title}
        customTitle={
          <Flex align="center" gap="base" pr={pxToRem(40)}>
            <AssetLogo
              id={[collateral.logoId, debt.logoId]}
              size="medium"
              collapsed
            />
            <Text fs="h7" fw={500} font="primary" color={getToken("text.high")}>
              {collateral.symbol}/{debt.symbol}
            </Text>
            {isNamedGroup(group) && (
              <Chip
                variant={group.name === "long" ? "green" : "red"}
                rounded
                size="extra-small"
              >
                {t(`multiply.group.${group.name}`)}
              </Chip>
            )}
            <Chip variant="slate" rounded size="extra-small">
              {t("cards.multiply.leverage", {
                value: getShownLeverage(
                  pair,
                  Number(formatUnits(position.leverage, WAD_DECIMALS)),
                ),
              })}
            </Chip>
          </Flex>
        }
      />
      <ModalBody>
        <Stack gap="xl">
          <Flex gap="base" wrap justify="space-between" align="flex-start">
            <Grid columnTemplate={STAT_COLUMNS} columnGap="xl" rowGap="base">
              <ValueStats
                wrap
                size="medium"
                label={t("multiply.positions.pnl")}
                isLoading={isCostPending}
                value={t("common:notAvailable")}
                customValue={
                  shown && (
                    <ValueStatsValue
                      size="medium"
                      sx={{ color: pnlColor(shown[unit]) }}
                    >
                      <AnimatedValue
                        value={shown[unit]}
                        format={(value) => formatPnl(value, unit)}
                        duration={VALUE_ANIMATION_MS}
                      />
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
                  bottomLabel={
                    value === undefined ? undefined : formatAmount(value)
                  }
                />
              ))}
            </Grid>
            {ranges.length > 1 && (
              <ChartTimeRange
                options={ranges.map((key) => ({
                  key,
                  label: t(`multiply.pnlHistory.range.${key}`),
                }))}
                selectedOption={range}
                onSelect={({ key }) => setRange(key)}
              />
            )}
          </Flex>
          <ChartState
            sx={{ height: CHART_HEIGHT }}
            isLoading={isLoading || !isModalOpen}
            isError={isError}
            errorMessage={t("multiply.pnlHistory.error")}
            isEmpty={!series.length}
          >
            <Chart
              definition={definition}
              ariaLabel={t("multiply.pnlHistory.chartLabel")}
              height={CHART_HEIGHT}
              onFocusChange={(point) =>
                setFocusedTime(point ? Number(point.xValue) : null)
              }
              renderTooltipBody={({ points }) => (
                <ChartTimeTooltipBody points={points} />
              )}
            />
          </ChartState>
          <Text fs="p6" color={getToken("text.low")}>
            {t(
              isShort
                ? "multiply.pnlHistory.definitionShort"
                : "multiply.pnlHistory.definition",
            )}
          </Text>
        </Stack>
      </ModalBody>
    </Modal>
  )
}
