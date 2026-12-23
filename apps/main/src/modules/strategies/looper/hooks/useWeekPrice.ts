import { USDT_ASSET_ID } from "@galacticcouncil/utils"
import { useQuery } from "@tanstack/react-query"
import { useMemo } from "react"

import { riskSeriesQuery } from "@/modules/strategies/looper/hooks/usePairRiskLevels"
import { getWeekSparkline } from "@/modules/strategies/looper/utils/sparkline"

// the series are quoted in USDT, so USDT itself has none
const USDT_SPARKLINE: ReturnType<typeof getWeekSparkline> = {
  points: [
    { time: 0, close: 1 },
    { time: 1, close: 1 },
  ],
  change: 0,
  domain: [0.99, 1.01],
}

export const useWeekPrice = (assetId: string) => {
  const isUsdt = assetId === USDT_ASSET_ID

  const { data, dataUpdatedAt, isPending } = useQuery({
    ...riskSeriesQuery(assetId),
    enabled: !isUsdt,
    // rows remount while the list scrolls
    retryOnMount: false,
  })

  const week = useMemo(
    () =>
      isUsdt
        ? USDT_SPARKLINE
        : getWeekSparkline(data ?? [], dataUpdatedAt / 1000),
    [isUsdt, data, dataUpdatedAt],
  )

  return { week, isLoading: !isUsdt && isPending }
}
