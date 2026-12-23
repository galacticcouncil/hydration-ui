import { Chart, Flex, Skeleton, Text } from "@galacticcouncil/ui/components"
import { useTheme } from "@galacticcouncil/ui/theme"
import { getToken } from "@galacticcouncil/ui/utils"
import { areaY, defineChart, lineY } from "@tanstack/charts"
import { scaleLinear } from "@tanstack/charts/scales/linear"
import { createSvgChartRenderer } from "@tanstack/charts/svg/renderer"
import { useMemo } from "react"
import { useTranslation } from "react-i18next"

import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { useWeekPrice } from "@/modules/strategies/looper/hooks/useWeekPrice"
import {
  priceChangeToken,
  type PricePoint,
} from "@/modules/strategies/looper/utils/sparkline"

const WIDTH = 80
const HEIGHT = 32
const STROKE_WIDTH = 1.5
const MARGIN = { top: 2, right: 0, bottom: 2, left: 0 }

const staticRenderer = createSvgChartRenderer<PricePoint, number, number>()

type PriceSparklineProps = {
  assetId: string
}

export const PriceSparkline: React.FC<PriceSparklineProps> = ({ assetId }) => {
  const { t } = useTranslation(["strategies", "common"])
  const { getToken: getThemeValue } = useTheme()
  const display = useResolveAssetDisplay()
  const { week, isLoading } = useWeekPrice(assetId)

  const color = getThemeValue(priceChangeToken(week?.change ?? 0))

  const definition = useMemo(() => {
    if (!week) return null
    const { points, domain } = week

    return defineChart({
      focus: false,
      margin: MARGIN,
      gradients: [
        {
          id: "area",
          y1: 0,
          y2: 1,
          stops: [
            { offset: 0, color, opacity: 0.35 },
            { offset: 1, color, opacity: 0 },
          ],
        },
      ],
      marks: [
        areaY(points, {
          x: "time",
          y1: domain[0],
          y2: "close",
          fill: "url(#area)",
          fillOpacity: 1,
        }),
        lineY(points, {
          x: "time",
          y: "close",
          stroke: color,
          strokeWidth: STROKE_WIDTH,
        }),
      ],
      x: { scale: scaleLinear, axis: false },
      y: { scale: scaleLinear().domain(domain), axis: false },
    })
  }, [week, color])

  if (isLoading)
    return (
      <Flex justify="flex-end">
        <Skeleton width={WIDTH} height={HEIGHT} />
      </Flex>
    )

  if (!week || !definition)
    return (
      <Text fs="p5" align="right" color={getToken("text.medium")}>
        {t("common:notAvailable")}
      </Text>
    )

  return (
    <Flex justify="flex-end" sx={{ pointerEvents: "none" }}>
      <Chart
        definition={definition}
        renderer={staticRenderer}
        ariaLabel={t("looper.select.debt.priceChange", {
          symbol: display(assetId).symbol,
          change: week.change * 100,
        })}
        width={WIDTH}
        height={HEIGHT}
        tabIndex={-1}
      />
    </Flex>
  )
}
