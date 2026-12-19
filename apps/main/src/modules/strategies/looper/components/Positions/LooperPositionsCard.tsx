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

import { LooperPairPositions } from "@/modules/strategies/looper/components/Positions/LooperPairPositions"
import {
  SChevron,
  SCollapseTrigger,
  SCountBadge,
  SFoldArea,
} from "@/modules/strategies/looper/components/Positions/LooperPositionsCard.styled"
import { LOOP_KINDS } from "@/modules/strategies/looper/components/Positions/LooperPositionsCard.utils"
import { isFromControl } from "@/modules/strategies/looper/components/Positions/LooperPositionsCard.utils"
import { LooperPositionsSummary } from "@/modules/strategies/looper/components/Positions/LooperPositionsSummary"
import { LooperPositionsSummarySkeleton } from "@/modules/strategies/looper/components/Positions/LooperPositionsSummarySkeleton"
import { USD_PEGGED } from "@/modules/strategies/looper/config/pairs"
import { useLooperPairsMetrics } from "@/modules/strategies/looper/hooks/useLooperPairMetrics"
import {
  useLooperPositions,
  useSavedLooperAccount,
} from "@/modules/strategies/looper/hooks/useLooperPositions"
import { useLooperRewards } from "@/modules/strategies/looper/hooks/useLooperRewards"
import { getLoopKind } from "@/modules/strategies/looper/utils/loops"
import { type PnlUnit } from "@/modules/strategies/looper/utils/pnl"
import { useLooperStore } from "@/states/looper"

export const LooperPositionsCard: React.FC = () => {
  const { t } = useTranslation(["strategies", "common"])
  const evmAddress = useEvmAddress()
  const { data: positions = [], isLoaded } = useLooperPositions()
  const { isLoaded: isRewardsLoaded } = useLooperRewards()
  const { saved } = useSavedLooperAccount()
  const pairs = useLooperPairsMetrics([
    ...new Map(positions.map((p) => [p.pair.slug, p.pair])).values(),
  ])

  const isOpen = useLooperStore((s) => s.positionsExpanded)
  const setIsOpen = useLooperStore((s) => s.setPositionsExpanded)
  const [loadedFor, setLoadedFor] = useState<string>()
  if (isLoaded && isRewardsLoaded && loadedFor !== evmAddress)
    setLoadedFor(evmAddress)
  const [pnlUnit, setPnlUnit] = useState<PnlUnit>("usd")
  const togglePnlUnit = () =>
    setPnlUnit((unit) => (unit === "usd" ? "percent" : "usd"))

  if (!evmAddress) return null

  const isLoading = loadedFor !== evmAddress
  const hasPositions = !isLoading && positions.length > 0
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
              {isOpen ? t("looper.positions.hide") : t("looper.positions.show")}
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
          <LooperPositionsSummarySkeleton hasRewards={saved.hasRewards} />
        ) : (
          <LooperPositionsSummary positions={positions} pairs={pairs} />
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
                    {t(`looper.positions.${kind}`)}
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
                    <LooperPairPositions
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
