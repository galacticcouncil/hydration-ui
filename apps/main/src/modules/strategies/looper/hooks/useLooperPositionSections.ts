import { uniqueBy } from "remeda"

import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { useCloseValues } from "@/modules/strategies/looper/hooks/useExitQuotes"
import { useLooperPairsMetrics } from "@/modules/strategies/looper/hooks/useLooperPairMetrics"
import { useLooperPositions } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { useLooperRewards } from "@/modules/strategies/looper/hooks/useLooperRewards"
import { usePositionCostBases } from "@/modules/strategies/looper/hooks/usePositionPnlHistory"
import {
  getLooperPositionSections,
  getRealizedUnit,
} from "@/modules/strategies/looper/utils/positions"

type LooperPositionSectionsOptions = {
  // principal histories and exit quotes, which only PnL needs
  readPnl?: boolean
}

export const useLooperPositionSections = ({
  readPnl = true,
}: LooperPositionSectionsOptions = {}) => {
  const {
    data: positions,
    isLoaded: isPositionsLoaded,
    isPending: isPositionsPending,
  } = useLooperPositions()
  const {
    byAddress,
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

  // every position reads its principal history for realized PnL; a cost basis
  // in it drives PnL where the contract's misses the price move or the yield
  const costUnits = new Map(
    markets.map((market) => [market.pair.slug, getRealizedUnit(market)]),
  )
  const withCostBasis = positions.flatMap((position) => {
    const unit = costUnits.get(position.pair.slug)
    return unit ? [{ position, unit }] : []
  })
  const costBases = usePositionCostBases(withCostBasis, readPnl && isSettled)
  const closeValues = useCloseValues(positions, markets, readPnl)

  return {
    ...getLooperPositionSections({
      positions,
      markets,
      display,
      costBases: new Map(
        withCostBasis.map(({ position }, i) => [
          position.address,
          costBases[i]!,
        ]),
      ),
      closeValues,
      rewards: byAddress,
      now: Date.now(),
    }),
    count: positions.length,
    isLoaded,
    isSettled,
  }
}
