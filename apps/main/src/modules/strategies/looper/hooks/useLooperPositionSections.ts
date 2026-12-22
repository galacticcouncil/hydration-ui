import { uniqueBy } from "remeda"

import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { useCloseValues } from "@/modules/strategies/looper/hooks/useExitQuotes"
import { useLooperPairsMetrics } from "@/modules/strategies/looper/hooks/useLooperPairMetrics"
import { useLooperPositions } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { useLooperRewards } from "@/modules/strategies/looper/hooks/useLooperRewards"
import {
  useClosedPositionResults,
  usePositionPrincipalHistories,
} from "@/modules/strategies/looper/hooks/usePositionPnlHistory"
import { getLooperPositionSections } from "@/modules/strategies/looper/utils/positions"

type LooperPositionSectionsOptions = {
  // principal histories and exit quotes, which only PnL needs
  readPnl?: boolean
}

export const useLooperPositionSections = ({
  readPnl = true,
}: LooperPositionSectionsOptions = {}) => {
  const {
    data: positions,
    closed: closedPositions,
    isLoaded: isPositionsLoaded,
    isPending: isPositionsPending,
  } = useLooperPositions()
  const {
    byAddress,
    program,
    isLoaded: isRewardsLoaded,
    isSettled: isRewardsSettled,
  } = useLooperRewards()
  const isLoaded = isPositionsLoaded && isRewardsLoaded
  const isSettled = !isPositionsPending && isRewardsSettled
  const display = useResolveAssetDisplay()
  const markets = useLooperPairsMetrics(
    uniqueBy(
      positions.map(({ pair }) => pair),
      ({ slug }) => slug,
    ),
  )

  const principalHistories = usePositionPrincipalHistories(
    positions,
    readPnl && isSettled,
  )
  const closeValues = useCloseValues(positions, markets, readPnl)
  const closes = useClosedPositionResults(closedPositions, {
    enabled: readPnl,
    canRead:
      isSettled && principalHistories.every(({ isPending }) => !isPending),
  })

  return {
    ...getLooperPositionSections({
      positions,
      markets,
      display,
      principalHistories: new Map(
        positions.map(({ address }, i) => [address, principalHistories[i]!]),
      ),
      closeValues,
      closedPositions,
      closes: new Map(
        closedPositions.map(({ address }, i) => [address, closes[i]!]),
      ),
      rewards: byAddress,
      program,
      unread: isPositionsLoaded ? null : { isLoading: isPositionsPending },
      now: Date.now(),
    }),
    count: positions.length,
    isPositionsLoaded,
    isLoaded,
    isSettled,
  }
}
