import {
  CollapsibleContent,
  CollapsibleRoot,
  Flex,
  Icon,
  Paper,
  Separator,
  Text,
} from "@galacticcouncil/ui/components"
import { useEvmAddress } from "@galacticcouncil/web3-connect"
import { ChevronDown } from "lucide-react"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { MultiplyPairPositions } from "@/modules/strategies/multiply/components/MultiplyPairPositions"
import {
  SChevron,
  SCollapseTrigger,
  SCountBadge,
  SFoldArea,
} from "@/modules/strategies/multiply/components/MultiplyPositionsCard.styled"
import { LOOP_KINDS } from "@/modules/strategies/multiply/components/MultiplyPositionsCard.utils"
import { isFromControl } from "@/modules/strategies/multiply/components/MultiplyPositionsCard.utils"
import { MultiplyPositionsSummary } from "@/modules/strategies/multiply/components/MultiplyPositionsSummary"
import { MultiplyPositionsSummarySkeleton } from "@/modules/strategies/multiply/components/MultiplyPositionsSummarySkeleton"
import { USD_PEGGED } from "@/modules/strategies/multiply/config/pairs"
import { useMultiplyPairsMetrics } from "@/modules/strategies/multiply/hooks/useMultiplyPairMetrics"
import {
  useMultiplyPositions,
  useSavedLooperAccount,
} from "@/modules/strategies/multiply/hooks/useMultiplyPositions"
import { useMultiplyRewards } from "@/modules/strategies/multiply/hooks/useMultiplyRewards"
import { getLoopKind } from "@/modules/strategies/multiply/utils/loops"
import { type PnlUnit } from "@/modules/strategies/multiply/utils/pnl"
import { useLooperStore } from "@/states/looper"

export const MultiplyPositionsCard: React.FC = () => {
  const { t } = useTranslation(["strategies", "common"])
  const evmAddress = useEvmAddress()
  const { data: positions = [], isLoaded } = useMultiplyPositions()
  const { isLoaded: isRewardsLoaded } = useMultiplyRewards()
  const { saved } = useSavedLooperAccount()
  // the positions' own pairs, not the list's rows: a group row shows only its best pair
  const pairs = useMultiplyPairsMetrics([
    ...new Map(positions.map((p) => [p.pair.slug, p.pair])).values(),
  ])

  const isOpen = useLooperStore((s) => s.positionsExpanded)
  const setIsOpen = useLooperStore((s) => s.setPositionsExpanded)
  // the first load per account only: a position opened later loads in place.
  // The rewards stat is in the summary, so the card waits for it too.
  const [loadedFor, setLoadedFor] = useState<string>()
  if (isLoaded && isRewardsLoaded && loadedFor !== evmAddress)
    setLoadedFor(evmAddress)
  // every position's PnL shows in the same unit; clicking one switches all
  const [pnlUnit, setPnlUnit] = useState<PnlUnit>("usd")
  const togglePnlUnit = () =>
    setPnlUnit((unit) => (unit === "usd" ? "percent" : "usd"))

  // without a wallet there is nothing to list; rewards are claimed from the page header
  if (!evmAddress) return null

  const isLoading = loadedFor !== evmAddress
  const hasPositions = !isLoading && positions.length > 0
  // a returning account that had positions sees the card loading at once;
  // anyone else sees it only once loaded, if there is anything to list
  const isShown = isLoading ? saved.count > 0 : hasPositions

  if (!isShown) return null

  const groups = LOOP_KINDS.map((kind) => {
    const rows = pairs.flatMap((row) => {
      const { pair, collateralReserve, debtReserve } = row
      const pairPositions = positions
        .filter((p) => p.pair.slug === pair.slug)
        .reverse()
      if (!pairPositions.length) return []
      const rowKind = getLoopKind(
        {
          assetId: pair.collateralAssetId,
          eMode: collateralReserve?.eModeCategoryId ?? 0,
        },
        {
          assetId: pair.debtAssetId,
          eMode: debtReserve?.eModeCategoryId ?? 0,
        },
        USD_PEGGED,
      )
      return rowKind === kind ? [{ ...row, pairPositions }] : []
    })
    return { kind, rows }
  }).filter(({ rows }) => rows.length)

  return (
    <Paper>
      <SFoldArea
        isTop
        inactive={!hasPositions}
        onClick={(e) => {
          if (!hasPositions || isFromControl(e)) return
          setIsOpen(!isOpen)
        }}
      >
        <Flex justify="space-between" align="center" gap="m" p="l" wrap>
          <Flex align="center" gap="base">
            <Text as="h2" font="primary" fs="base" fw={500}>
              {t("common:myPositions")}
            </Text>
            {hasPositions && <SCountBadge>{positions.length}</SCountBadge>}
          </Flex>
          {hasPositions && (
            <SCollapseTrigger
              type="button"
              aria-expanded={isOpen}
              onClick={() => setIsOpen(!isOpen)}
            >
              {isOpen
                ? t("multiply.positions.hide")
                : t("multiply.positions.show")}
              <SChevron isOpen={isOpen}>
                <Icon component={ChevronDown} size="s" />
              </SChevron>
            </SCollapseTrigger>
          )}
        </Flex>
      </SFoldArea>
      <Separator />
      <SFoldArea
        isBottom={!isOpen}
        inactive={isOpen || !hasPositions}
        onClick={(e) =>
          hasPositions && !isOpen && !isFromControl(e) && setIsOpen(true)
        }
      >
        {isLoading ? (
          <MultiplyPositionsSummarySkeleton hasRewards={saved.hasRewards} />
        ) : (
          <MultiplyPositionsSummary positions={positions} pairs={pairs} />
        )}
      </SFoldArea>
      <CollapsibleRoot open={hasPositions && isOpen}>
        <CollapsibleContent>
          <Separator />
          <Flex direction="column" gap="xl" pt="m" px="l" pb="l">
            {groups.map(({ kind, rows }) => (
              <Flex key={kind} direction="column" gap="base">
                {groups.length > 1 && (
                  <Text as="h3" font="primary" fs="p2" fw={500}>
                    {t(`multiply.positions.${kind}`)}
                  </Text>
                )}
                {rows.map(
                  ({
                    pair,
                    data,
                    collateralReserve,
                    debtReserve,
                    pairPositions,
                  }) => (
                    <MultiplyPairPositions
                      key={pair.slug}
                      pair={pair}
                      kind={kind}
                      positions={pairPositions}
                      collateralPriceUsd={Number(
                        collateralReserve?.priceInUsd ?? 0,
                      )}
                      debtPriceUsd={Number(debtReserve?.priceInUsd ?? 0)}
                      supplyApy={data?.supplyApy ?? null}
                      supplyApyWithoutProgram={
                        data?.supplyApyWithoutProgram ?? null
                      }
                      borrowApy={data?.borrowApy ?? null}
                      pnlUnit={pnlUnit}
                      onPnlUnitToggle={togglePnlUnit}
                    />
                  ),
                )}
              </Flex>
            ))}
          </Flex>
        </CollapsibleContent>
      </CollapsibleRoot>
    </Paper>
  )
}
