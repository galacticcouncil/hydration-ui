import {
  CandleInterval,
  CandleSnapshotResponse,
  candlesQuery,
  hyperliquidQueryKeys,
} from "@galacticcouncil/hyperliquid/queries"
import { CandleEvent } from "@galacticcouncil/hyperliquid/subscriptions"
import {
  Box,
  Flex,
  Separator,
  Stack,
  Text,
  TradingViewChart,
} from "@galacticcouncil/ui/components"
import {
  OhlcData,
  toUTCTimestamp,
} from "@galacticcouncil/ui/components/TradingViewChart/utils"
import { getToken } from "@galacticcouncil/ui/utils"
import { useQuery } from "@tanstack/react-query"
import { FC, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"

import { ChartState } from "@/components/ChartState/ChartState"
import { ChartTimeRange } from "@/components/ChartTimeRange/ChartTimeRange"
import { HYPERLIQUID } from "@/config/hyperliquid"
import { PANE_HEADER_HEIGHT } from "@/modules/perps/components/PerpsOrderBook.styled"
import { usePerpsStream } from "@/modules/perps/PerpsPage.stream"
import { mergeCandle } from "@/modules/perps/utils/candles"
import { getMarketPair } from "@/modules/perps/utils/pair"

const INTERVALS = ["5m", "15m", "1h", "4h", "1d"] as const

type ChartInterval = (typeof INTERVALS)[number]

const useLiveCandles = (coin: string, interval: CandleInterval) => {
  usePerpsStream<CandleSnapshotResponse, CandleEvent>({
    queryKey: hyperliquidQueryKeys.candles(
      HYPERLIQUID.isTestnet,
      coin,
      interval,
    ),
    subscribe: (client, listener) =>
      client.candle({ coin, interval }, listener),
    update: mergeCandle,
    enabled: !!coin,
  })

  return useQuery(candlesQuery(HYPERLIQUID.isTestnet, coin, interval))
}

type Props = {
  symbol: string
  coin: string
  /** Height of the chart itself, below the title row. */
  height: number
}

export const PerpsChart: FC<Props> = ({ symbol, coin, height }) => {
  const { t } = useTranslation("perps")
  const [interval, setInterval] = useState<ChartInterval>("1h")

  const { data, isLoading, isError } = useLiveCandles(coin, interval)

  const candles = useMemo<OhlcData[]>(
    () =>
      (data ?? []).map((candle) => ({
        time: toUTCTimestamp(candle.t),
        open: Number(candle.o),
        high: Number(candle.h),
        low: Number(candle.l),
        close: Number(candle.c),
      })),
    [data],
  )

  const options = useMemo(
    () =>
      INTERVALS.map((key) => ({
        key,
        label: t(`chart.interval.${key}`),
      })),
    [t],
  )

  return (
    <Stack>
      <Flex
        justify="space-between"
        align="center"
        gap="s"
        // Fixed, not min: the time range's own vertical padding would grow the row.
        sx={{ height: PANE_HEADER_HEIGHT }}
      >
        <Text fs="p4" fw={500} color={getToken("text.high")}>
          {t("pair", getMarketPair(symbol))}
        </Text>
        <ChartTimeRange
          options={options}
          selectedOption={interval}
          onSelect={(option) => setInterval(option.key)}
        />
      </Flex>
      <Separator mx="-m" />
      {/* Bleeds over the card's side padding (and the column gap) so the grid runs edge to edge. */}
      <Box sx={{ height }} mx="-m">
        <ChartState
          sx={{ height }}
          isLoading={isLoading}
          isError={isError}
          isEmpty={!candles.length}
        >
          <TradingViewChart
            // A new market or interval starts zoomed out, not on the last view.
            key={`${coin}-${interval}`}
            type="Candlestick"
            data={candles}
            height={height}
            showGrid
          />
        </ChartState>
      </Box>
    </Stack>
  )
}
