import {
  Box,
  Paper,
  Stack,
  ToggleGroup,
  ToggleGroupItem,
} from "@galacticcouncil/ui/components"
import { useBreakpoints } from "@galacticcouncil/ui/theme"
import { Navigate, useNavigate, useSearch } from "@tanstack/react-router"
import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"

import { TwoColumnGrid } from "@/modules/layout/components/TwoColumnGrid/TwoColumnGrid"
import { ReserveApyProvider } from "@/modules/money-market/apy/ReserveApyProvider"
import { CustomLoopWizard } from "@/modules/strategies/multiply/components/CustomLoopWizard"
import { LoopTradeTabs } from "@/modules/strategies/multiply/components/LoopTradeTabs"
import { MultiplyAboutCard } from "@/modules/strategies/multiply/components/MultiplyAboutCard"
import { MultiplyDepositModal } from "@/modules/strategies/multiply/components/MultiplyDepositModal"
import { MultiplyDetailsCard } from "@/modules/strategies/multiply/components/MultiplyDetailsCard"
import { MultiplyHeader } from "@/modules/strategies/multiply/components/MultiplyHeader"
import { MultiplyOpenForm } from "@/modules/strategies/multiply/components/MultiplyOpenForm"
import { MultiplyPairDetailsModal } from "@/modules/strategies/multiply/components/MultiplyPairDetailsModal"
import { MultiplyPositionsCard } from "@/modules/strategies/multiply/components/MultiplyPositionsCard"
import { MultiplyRewardsClaim } from "@/modules/strategies/multiply/components/MultiplyRewardsClaim"
import { TradeOpenForm } from "@/modules/strategies/multiply/components/TradeOpenForm"
import {
  isCustomLoop,
  type MultiplyPair,
  type TradeSide,
} from "@/modules/strategies/multiply/config/pairs"
import {
  useCustomLoopsStore,
  useMultiplyPairs,
} from "@/modules/strategies/multiply/hooks/useCustomLoops"
import { useLooper } from "@/modules/strategies/multiply/hooks/useLooperFactory"
import { LoopOptionsProvider } from "@/modules/strategies/multiply/hooks/useLoopOptions"
import { useLoopSelection } from "@/modules/strategies/multiply/hooks/useLoopSelection"
import {
  useMultiplyPositions,
  useSavedLooperAccount,
} from "@/modules/strategies/multiply/hooks/useMultiplyPositions"
import { useMultiplyRewards } from "@/modules/strategies/multiply/hooks/useMultiplyRewards"
import { getLoopsToRestore } from "@/modules/strategies/multiply/utils/loops"
import {
  resolveTradePair,
  switchTradeSide,
} from "@/modules/strategies/multiply/utils/trade"
import { useRpcProvider } from "@/providers/rpcProvider"

const MultiplyPageContent: React.FC = () => {
  const { t } = useTranslation("strategies")
  const search = useSearch({ from: "/strategies/looper/" })
  const navigate = useNavigate({ from: "/strategies/looper/" })
  const allPairs = useMultiplyPairs()
  const { data: positions, isLoaded } = useMultiplyPositions()
  const { positions: rewarded, isLoaded: isRewardsLoaded } =
    useMultiplyRewards()
  const { saved, save } = useSavedLooperAccount()
  const [isWizardOpen, setIsWizardOpen] = useState(false)
  const [depositPair, setDepositPair] = useState<MultiplyPair | null>(null)
  const [detailsSlug, setDetailsSlug] = useState<string | null>(null)
  const addLoop = useCustomLoopsStore((s) => s.add)

  const { mode } = useLooper()
  const isAdvanced = mode === "advanced"
  const side = isAdvanced ? search.side : undefined

  // the URL pair, or a fallback derived from it (the URL is not rewritten);
  // a long or short resolves its own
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

  // A position on a loop missing from the list (another device, or removed)
  // puts the loop back, so the table, selector and positions agree.
  useEffect(() => {
    getLoopsToRestore(
      (positions ?? []).map((p) => p.pair),
      allPairs,
      isCustomLoop,
    ).forEach(addLoop)
  }, [positions, allPairs, addLoop])

  // remembered for the next visit, which lays the positions card out from it
  const count = positions?.length ?? 0
  const hasRewards = rewarded.length > 0
  useEffect(() => {
    if (isLoaded) save({ count })
  }, [isLoaded, count, save])
  useEffect(() => {
    if (isRewardsLoaded) save({ hasRewards })
  }, [isRewardsLoaded, hasRewards, save])

  // below md the grid stacks into one column, so the page splits into tabs
  const { gte } = useBreakpoints()
  const stacked = !gte("md")
  const [tab, setTab] = useState<"overview" | "positions">("overview")
  // rewards outlive a close, and are claimed from the positions card
  // until loaded, the last visit's answer, so the tabs do not pop in late
  const hasPositions =
    (isLoaded ? count > 0 : saved.count > 0) ||
    (isRewardsLoaded ? hasRewards : saved.hasRewards)
  const showOverview = !stacked || !hasPositions || tab === "overview"
  const showPositions = !stacked || (hasPositions && tab === "positions")

  return (
    <Stack gap="xxl">
      <MultiplyHeader />

      {stacked && hasPositions && (
        <ToggleGroup
          type="single"
          fullWidth
          value={tab}
          onValueChange={(value) => value && setTab(value)}
        >
          <ToggleGroupItem value="overview">
            {t("multiply.tab.overview")}
          </ToggleGroupItem>
          <ToggleGroupItem value="positions">
            {t("multiply.tab.myPositions")}
          </ToggleGroupItem>
        </ToggleGroup>
      )}

      <TwoColumnGrid template="sidebar">
        <Stack gap="xl" minWidth={0} sx={{ order: [1, null, 0] }}>
          {stacked && !positions?.length && (
            <MultiplyRewardsClaim variant="section" />
          )}
          {showPositions && <MultiplyPositionsCard />}

          {showOverview && (
            <>
              <MultiplyDetailsCard
                pairs={pairs}
                onCustomLoop={() => setIsWizardOpen(true)}
                onDeposit={setDepositPair}
                onDetails={(next) => setDetailsSlug(next.slug)}
              />

              <MultiplyAboutCard />
            </>
          )}
        </Stack>

        {showOverview && (
          <Box minWidth={0}>
            <Paper px="primary">
              {isAdvanced && (
                <Box pt="primary">
                  <LoopTradeTabs side={side} onChange={selectSide} />
                </Box>
              )}
              {side ? (
                <TradeOpenForm
                  side={side}
                  requested={search}
                  onPairChange={(collateral, debt) =>
                    selectPair(collateral, debt, side)
                  }
                />
              ) : (
                <MultiplyOpenForm
                  key={pair.collateralAssetId}
                  pair={pair}
                  metrics={selected.data}
                  risk={selected.risk}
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

      <MultiplyDepositModal
        pair={depositPair}
        onClose={() => setDepositPair(null)}
      />

      <MultiplyPairDetailsModal
        row={pairs.find((p) => p.pair.slug === detailsSlug) ?? null}
        onClose={() => setDetailsSlug(null)}
      />
    </Stack>
  )
}

export const MultiplyPage: React.FC = () => {
  const { featureFlags, isReady } = useRpcProvider()

  if (isReady && !featureFlags.looperEnabled) {
    return <Navigate to="/strategies" />
  }

  return (
    <ReserveApyProvider>
      <LoopOptionsProvider>
        <MultiplyPageContent />
      </LoopOptionsProvider>
    </ReserveApyProvider>
  )
}
