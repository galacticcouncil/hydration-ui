import { uniqueBy } from "remeda"

import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { useLooperPairsMetrics } from "@/modules/strategies/looper/hooks/useLooperPairMetrics"
import { useLooperPositions } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { useLooperRewards } from "@/modules/strategies/looper/hooks/useLooperRewards"
import { usePositionCostBases } from "@/modules/strategies/looper/hooks/usePositionPnlHistory"
import {
  getLooperPositionSections,
  needsCostBasis,
} from "@/modules/strategies/looper/utils/positions"

type LooperPositionSectionsOptions = {
  readCostBases?: boolean
}

export const useLooperPositionSections = ({
  readCostBases = true,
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

  const costBasisSlugs = markets
    .filter(needsCostBasis)
    .map(({ pair }) => pair.slug)
  const withCostBasis = positions.filter(({ pair }) =>
    costBasisSlugs.includes(pair.slug),
  )
  const costBases = usePositionCostBases(
    withCostBasis,
    readCostBases && isSettled,
  )

  return {
    ...getLooperPositionSections({
      positions,
      markets,
      display,
      costBases: new Map(
        withCostBasis.map(({ address }, i) => [address, costBases[i]!]),
      ),
      rewards: byAddress,
      now: Date.now(),
    }),
    count: positions.length,
    isLoaded,
    isSettled,
  }
}
