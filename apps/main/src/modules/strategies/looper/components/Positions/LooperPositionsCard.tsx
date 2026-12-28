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
import { groupBy, values } from "remeda"

import { LooperClosedPositions } from "@/modules/strategies/looper/components/Positions/LooperClosedPositions"
import { LooperPairPositions } from "@/modules/strategies/looper/components/Positions/LooperPairPositions"
import {
  SChevron,
  SCollapseTrigger,
  SCountBadge,
  SFoldArea,
} from "@/modules/strategies/looper/components/Positions/LooperPositionsCard.styled"
import { isFromControl } from "@/modules/strategies/looper/components/Positions/LooperPositionsCard.utils"
import { LooperPositionsSummary } from "@/modules/strategies/looper/components/Positions/LooperPositionsSummary"
import { LooperPositionsSummarySkeleton } from "@/modules/strategies/looper/components/Positions/LooperPositionsSummarySkeleton"
import { useSavedLooperAccount } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { useLooperPositionSections } from "@/modules/strategies/looper/hooks/useLooperPositionSections"
import { type PnlUnit } from "@/modules/strategies/looper/utils/pnl"
import { useLooperStore } from "@/states/looper"

type Props = {
  // without the header there is no way to unfold the card, so it stays open
  readonly hideHeader?: boolean
}

export const LooperPositionsCard: React.FC<Props> = ({
  hideHeader = false,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const evmAddress = useEvmAddress()
  const { saved } = useSavedLooperAccount()
  const isExpanded = useLooperStore((s) => s.positionsExpanded)
  const isOpen = hideHeader || isExpanded
  const { sections, closed, summary, count, isLoaded } =
    useLooperPositionSections({ readPnl: isOpen })
  const setIsOpen = useLooperStore((s) => s.setPositionsExpanded)
  const [loadedFor, setLoadedFor] = useState<string>()
  if (isLoaded && loadedFor !== evmAddress) setLoadedFor(evmAddress)
  const [pnlUnit, setPnlUnit] = useState<PnlUnit>("usd")
  const togglePnlUnit = () =>
    setPnlUnit((unit) => (unit === "usd" ? "percent" : "usd"))

  if (!evmAddress) return null

  const isLoading = loadedFor !== evmAddress
  const hasOpenPositions = count > 0
  const hasPositions = !isLoading && (hasOpenPositions || closed.length > 0)
  const isShown = isLoading ? saved.count > 0 : hasPositions

  if (!isShown) return null

  return (
    <Paper>
      {!hideHeader && (
        <>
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
                {hasPositions && hasOpenPositions && (
                  <SCountBadge>{count}</SCountBadge>
                )}
              </Flex>
              {hasPositions && (
                <SCollapseTrigger
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setIsOpen(!isOpen)}
                >
                  {isOpen
                    ? t("looper.positions.hide")
                    : t("looper.positions.show")}
                  <SChevron isOpen={isOpen}>
                    <Icon component={ChevronDown} size="s" />
                  </SChevron>
                </SCollapseTrigger>
              )}
            </Flex>
          </SFoldArea>
          <Separator />
        </>
      )}
      <SFoldArea
        isBottom={!isOpen}
        inactive={isOpen || !hasPositions}
        onClick={(e) =>
          hasPositions && !isOpen && !isFromControl(e) && setIsOpen(true)
        }
      >
        {isLoading ? (
          <LooperPositionsSummarySkeleton
            hasTotalPnl={isOpen}
            hasRewards={saved.hasRewards}
          />
        ) : (
          <LooperPositionsSummary
            netValueUsd={summary.netValueUsd}
            exposureUsd={summary.exposureUsd}
            totalPnl={isOpen ? summary.totalPnl : undefined}
            hasRewards={hasOpenPositions}
          />
        )}
      </SFoldArea>
      <CollapsibleRoot open={hasPositions && isOpen}>
        <CollapsibleContent>
          <Separator />
          <Flex direction="column" gap="xl" pt="m" px="l" pb="l">
            {sections.map(({ kind, rows }) => (
              <Flex key={kind} direction="column" gap="base">
                {sections.length > 1 && (
                  <Text as="h3" font="primary" fs="p2" fw={500}>
                    {t(`looper.positions.${kind}`)}
                  </Text>
                )}
                {values(groupBy(rows, ({ pair }) => pair.slug)).map(
                  (pairRows) => (
                    <LooperPairPositions
                      key={pairRows[0].pair.slug}
                      rows={pairRows}
                      pnlUnit={pnlUnit}
                      onPnlUnitToggle={togglePnlUnit}
                    />
                  ),
                )}
              </Flex>
            ))}
            <LooperClosedPositions rows={closed} />
          </Flex>
        </CollapsibleContent>
      </CollapsibleRoot>
    </Paper>
  )
}
