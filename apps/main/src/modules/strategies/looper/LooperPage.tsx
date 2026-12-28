import {
  Box,
  Chip,
  Paper,
  Stack,
  ToggleGroup,
  ToggleGroupItem,
} from "@galacticcouncil/ui/components"
import { useBreakpoints } from "@galacticcouncil/ui/theme"
import { Navigate, useNavigate, useSearch } from "@tanstack/react-router"
import { useCallback, useEffect, useState } from "react"
import { useTranslation } from "react-i18next"

import { TwoColumnGrid } from "@/modules/layout/components/TwoColumnGrid/TwoColumnGrid"
import { ReserveApyProvider } from "@/modules/money-market/apy/ReserveApyProvider"
import { LooperDetailsCard } from "@/modules/strategies/looper/components/AvailableLoops/LooperDetailsCard"
import { LooperAboutCard } from "@/modules/strategies/looper/components/LooperAboutCard"
import { LooperHeader } from "@/modules/strategies/looper/components/LooperHeader"
import { CustomLoopWizard } from "@/modules/strategies/looper/components/LoopPicker/CustomLoopWizard"
import { LooperDepositModal } from "@/modules/strategies/looper/components/OpenPosition/LooperDepositModal"
import { LooperOpenForm } from "@/modules/strategies/looper/components/OpenPosition/LooperOpenForm"
import { LoopTradeTabs } from "@/modules/strategies/looper/components/OpenPosition/LoopTradeTabs"
import { TradeOpenForm } from "@/modules/strategies/looper/components/OpenPosition/TradeOpenForm"
import { LooperPairDetailsModal } from "@/modules/strategies/looper/components/PairDetails/LooperPairDetailsModal"
import { LooperPositionsCard } from "@/modules/strategies/looper/components/Positions/LooperPositionsCard"
import { LooperRewardsClaim } from "@/modules/strategies/looper/components/Rewards/LooperRewardsClaim"
import {
  isCustomLoop,
  type LooperPair,
  type TradeSide,
} from "@/modules/strategies/looper/config/pairs"
import {
  useCustomLoopsStore,
  useLooperPairs,
} from "@/modules/strategies/looper/hooks/useCustomLoops"
import {
  useLooperPositions,
  useSavedLooperAccount,
} from "@/modules/strategies/looper/hooks/useLooperPositions"
import {
  LooperRewardsProvider,
  useLooperRewards,
} from "@/modules/strategies/looper/hooks/useLooperRewards"
import { LoopOptionsProvider } from "@/modules/strategies/looper/hooks/useLoopOptions"
import { useLoopSelection } from "@/modules/strategies/looper/hooks/useLoopSelection"
import { getLoopsToRestore } from "@/modules/strategies/looper/utils/loops"
import {
  resolveTradePair,
  switchTradeSide,
} from "@/modules/strategies/looper/utils/trade"
import { useRpcProvider } from "@/providers/rpcProvider"

const LooperPageContent: React.FC = () => {
  const { t } = useTranslation(["strategies", "common"])
  const search = useSearch({ from: "/strategies/looper/" })
  const navigate = useNavigate({ from: "/strategies/looper/" })
  const allPairs = useLooperPairs()
  const { data: positions, closed, isLoaded } = useLooperPositions()
  const { positions: rewarded, isLoaded: isRewardsLoaded } = useLooperRewards()
  const { saved, save } = useSavedLooperAccount()
  const [isWizardOpen, setIsWizardOpen] = useState(false)
  const [depositPair, setDepositPair] = useState<LooperPair | null>(null)
  const [detailsSlug, setDetailsSlug] = useState<string | null>(null)
  // a new identity rebuilds the table's columns, which remounts every cell
  const openDetails = useCallback(
    (next: LooperPair) => setDetailsSlug(next.slug),
    [],
  )
  const addLoop = useCustomLoopsStore((s) => s.add)

  const { side } = search

  const {
    pair,
    selected,
    rows: pairs,
  } = useLoopSelection(
    side ? {} : { collateral: search.collateral, debt: search.debt },
    allPairs,
  )

  const selectPair = (collateral: string, debt: string, pairSide?: TradeSide) =>
    navigate({ search: { collateral, debt, side: pairSide }, replace: true })

  const selectSide = (next: TradeSide | undefined) => {
    if (next === side) return
    if (!next || !side)
      return navigate({ search: { side: next }, replace: true })
    const { collateralAssetId, debtAssetId } = switchTradeSide(
      side,
      next,
      resolveTradePair(side, search),
    )
    selectPair(collateralAssetId, debtAssetId, next)
  }

  useEffect(() => {
    getLoopsToRestore(
      (positions ?? []).map((p) => p.pair),
      allPairs,
      isCustomLoop,
    ).forEach(addLoop)
  }, [positions, allPairs, addLoop])

  const count = positions.length + closed.length
  const hasRewards = rewarded.length > 0
  useEffect(() => {
    if (isLoaded) save({ count })
  }, [isLoaded, count, save])
  useEffect(() => {
    if (isRewardsLoaded) save({ hasRewards })
  }, [isRewardsLoaded, hasRewards, save])

  const { gte } = useBreakpoints()
  const stacked = !gte("md")
  const [tab, setTab] = useState<"overview" | "positions">("overview")
  const hasPositions =
    (isLoaded ? count > 0 : saved.count > 0) ||
    (isRewardsLoaded ? hasRewards : saved.hasRewards)
  const showOverview = !stacked || !hasPositions || tab === "overview"
  const showPositions = !stacked || (hasPositions && tab === "positions")

  return (
    <Stack gap="xxl">
      <LooperHeader />

      {stacked && hasPositions && (
        <ToggleGroup
          type="single"
          fullWidth
          value={tab}
          onValueChange={(value) => value && setTab(value)}
        >
          <ToggleGroupItem value="overview">
            {t("looper.tab.overview")}
          </ToggleGroupItem>
          <ToggleGroupItem value="positions">
            {t("common:myPositions")}
            {positions.length > 0 && (
              <Chip rounded size="extra-small">
                {positions.length}
              </Chip>
            )}
          </ToggleGroupItem>
        </ToggleGroup>
      )}

      <TwoColumnGrid template="sidebar">
        <Stack gap="xl" minWidth={0} sx={{ order: [1, null, 0] }}>
          {stacked && isLoaded && !positions.length && (
            <LooperRewardsClaim variant="section" />
          )}
          {showPositions && <LooperPositionsCard hideHeader={stacked} />}

          {showOverview && (
            <>
              <LooperDetailsCard
                pairs={pairs}
                onCustomLoop={() => setIsWizardOpen(true)}
                onDeposit={setDepositPair}
                onDetails={openDetails}
              />

              <LooperAboutCard />
            </>
          )}
        </Stack>

        {showOverview && (
          <Box minWidth={0}>
            <Paper px="primary">
              <Box pt="primary">
                <LoopTradeTabs side={side} onChange={selectSide} />
              </Box>
              {side ? (
                <TradeOpenForm
                  side={side}
                  requested={search}
                  onPairChange={(collateral, debt) =>
                    selectPair(collateral, debt, side)
                  }
                />
              ) : (
                <LooperOpenForm
                  key={pair.collateralAssetId}
                  pair={pair}
                  metrics={selected.data}
                  riskAt={selected.riskAt}
                  collateralReserve={selected.collateralReserve}
                  debtReserve={selected.debtReserve}
                  onPairChange={selectPair}
                />
              )}
            </Paper>
          </Box>
        )}
      </TwoColumnGrid>

      {isWizardOpen && (
        <CustomLoopWizard
          onClose={() => setIsWizardOpen(false)}
          onSelect={(next) =>
            selectPair(next.collateralAssetId, next.debtAssetId)
          }
        />
      )}

      <LooperDepositModal
        pair={depositPair}
        onClose={() => setDepositPair(null)}
      />

      <LooperPairDetailsModal
        row={pairs.find((p) => p.pair.slug === detailsSlug) ?? null}
        onClose={() => setDetailsSlug(null)}
      />
    </Stack>
  )
}

export const LooperPage: React.FC = () => {
  const { featureFlags, isReady } = useRpcProvider()

  if (isReady && !featureFlags.looperEnabled) {
    return <Navigate to="/strategies" />
  }

  return (
    <ReserveApyProvider>
      <LoopOptionsProvider>
        <LooperRewardsProvider>
          <LooperPageContent />
        </LooperRewardsProvider>
      </LoopOptionsProvider>
    </ReserveApyProvider>
  )
}
