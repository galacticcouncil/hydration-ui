import { hexToRgba } from "@galacticcouncil/utils"
import {
  createChart,
  IChartApi,
  IRange,
  LineType,
  SeriesType,
  Time,
} from "lightweight-charts"
import {
  RefObject,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react"

import { Box } from "@/components"
import { Crosshair } from "@/components/TradingViewChart/components/Crosshair"
import { PriceIndicator } from "@/components/TradingViewChart/components/PriceIndicator"
import {
  crosshair,
  grid,
  gridLines,
  layout,
  leftPriceScale,
  rightPriceScale,
  timeScale,
} from "@/components/TradingViewChart/config"
import {
  BaselineChartData,
  CrosshairCallbackData,
  hasVolumeData,
  OhlcData,
  renderSeries,
  setSeriesData,
  subscribeCrosshairMove,
} from "@/components/TradingViewChart/utils"
import { useBreakpoints, useUiScale } from "@/styles/media"
import { useTheme } from "@/theme"

export type TradingViewChartRef = {
  resetZoom: () => void
}

type ChartTypeProps =
  | {
      type: Extract<SeriesType, "Candlestick">
      onCrosshairMove?: (data: OhlcData | null) => void
    }
  | {
      type?: Extract<SeriesType, "Baseline">
      onCrosshairMove?: (data: BaselineChartData | null) => void
    }

export type TradingViewChartProps = ChartTypeProps & {
  ref?: RefObject<TradingViewChartRef | null>
  data: Array<OhlcData>
  height?: number
  hidePriceIndicator?: boolean
  showGrid?: boolean
  timeframe?: string
}

export const TradingViewChart: React.FC<TradingViewChartProps> = ({
  ref,
  data,
  type = "Baseline",
  height = 400,
  hidePriceIndicator,
  showGrid,
  onCrosshairMove,
}) => {
  const chartContainerRef = useRef<HTMLDivElement | null>(null)
  const crosshairRef = useRef<HTMLDivElement | null>(null)
  const priceIndicatorRef = useRef<HTMLDivElement | null>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const seriesRef = useRef<ReturnType<typeof renderSeries> | null>(null)
  const visibleRangeRef = useRef<IRange<Time> | null>(null)
  const dataRef = useRef(data)

  useImperativeHandle(ref, () => ({
    resetZoom: () => chartRef.current?.timeScale().fitContent(),
  }))

  const onCrosshairMoveRef = useRef(onCrosshairMove)
  useEffect(() => {
    onCrosshairMoveRef.current = onCrosshairMove
  }, [onCrosshairMove])

  const [crosshairData, setCrosshairData] =
    useState<CrosshairCallbackData>(null)

  const { themeProps } = useTheme()
  const uiScale = useUiScale()
  const { isMobile } = useBreakpoints()
  const hasVolume = hasVolumeData(data)

  useEffect(() => {
    if (!chartContainerRef.current) return

    const chart = createChart(chartContainerRef.current, {
      autoSize: true,
      height,
      layout: layout(themeProps, uiScale),
      rightPriceScale,
      leftPriceScale,
      grid: showGrid ? gridLines(themeProps) : grid,
      timeScale,
      crosshair: crosshair(themeProps),
      handleScroll: isMobile
        ? {
            horzTouchDrag: true,
            vertTouchDrag: false,
          }
        : undefined,
      handleScale: isMobile
        ? {
            axisPressedMouseMove: true,
            mouseWheel: true,
            pinch: true,
          }
        : undefined,
    })

    const series = renderSeries(
      chart,
      type,
      hasVolume,
      {
        upColor: themeProps.details.values.positive,
        downColor: themeProps.details.values.negative,
        lineColor: themeProps.details.chart,
        volumeBarColor: hexToRgba(themeProps.details.chart, 0.3),
      },
      {
        lineType: LineType.Curved,
      },
    )

    setSeriesData(series, dataRef.current)

    if (visibleRangeRef.current) {
      chart.timeScale().setVisibleRange(visibleRangeRef.current)
    } else {
      chart.timeScale().fitContent()
    }

    chartRef.current = chart
    seriesRef.current = series

    if (
      crosshairRef.current &&
      (hidePriceIndicator || !!priceIndicatorRef.current)
    ) {
      subscribeCrosshairMove(
        chart,
        series,
        chartContainerRef.current,
        crosshairRef.current,
        priceIndicatorRef.current,
        (data) => {
          setCrosshairData(data)
          onCrosshairMoveRef.current?.((data?.data ?? null) as never)
        },
      )
    }

    return () => {
      visibleRangeRef.current = chart.timeScale().getVisibleRange()
      chartRef.current = null
      seriesRef.current = null
      chart.remove()
    }
  }, [
    hasVolume,
    height,
    themeProps,
    type,
    hidePriceIndicator,
    showGrid,
    uiScale,
    isMobile,
  ])

  // Apart from the effect above: rebuilding the chart for every live candle
  // would stop a drag and drop the crosshair.
  useEffect(() => {
    const wasEmpty = !dataRef.current.length
    dataRef.current = data

    if (!chartRef.current || !seriesRef.current) return

    setSeriesData(seriesRef.current, data)
    if (wasEmpty) chartRef.current.timeScale().fitContent()
  }, [data])

  return (
    <Box
      sx={{
        position: "relative",
        touchAction: isMobile ? "pan-y pinch-zoom" : undefined,
      }}
    >
      <div ref={chartContainerRef} />
      <Crosshair ref={crosshairRef} {...crosshairData} />
      {!hidePriceIndicator && <PriceIndicator ref={priceIndicatorRef} />}
    </Box>
  )
}
