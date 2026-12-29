import {
  CollapsibleContent,
  CollapsibleRoot,
  Flex,
  Icon,
  Paper,
  Separator,
  Stack,
  Text,
} from "@galacticcouncil/ui/components"
import { useEvmAddress } from "@galacticcouncil/web3-connect"
import { ChevronDown } from "lucide-react"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { groupBy, values } from "remeda"

import { LooperClosedPositionCard } from "@/modules/strategies/looper/components/Positions/LooperClosedPositionCard"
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
import {
  type LooperPositionsTab,
  LooperPositionsTabs,
} from "@/modules/strategies/looper/components/Positions/LooperPositionsTabs"
import { useSavedLooperAccount } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { useLooperPositionSections } from "@/modules/strategies/looper/hooks/useLooperPositionSections"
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
  const [selectedTab, setSelectedTab] = useState<LooperPositionsTab>("open")

  if (!evmAddress) return null

  const isLoading = loadedFor !== evmAddress
  const hasOpenPositions = count > 0
  const hasPositions = !isLoading && (hasOpenPositions || closed.length > 0)
  const isShown = isLoading ? saved.count > 0 : hasPositions

  if (!isShown) return null

  const hasTabs = hasPositions && closed.length > 0
  const tab = !hasTabs ? "open" : hasOpenPositions ? selectedTab : "closed"
  const isClosedTabOpen = isOpen && tab === "closed"
  const canFold = hasPositions && !hideHeader

  return (
    <Paper>
      {(!hideHeader || hasTabs) && (
        <>
          <SFoldArea
            isTop
            inactive={!canFold}
            onClick={(e) => {
              if (!canFold || isFromControl(e)) return
              setIsOpen(!isOpen)
            }}
          >
            <Flex justify="space-between" align="center" gap="m" p="l" wrap>
              {hasTabs ? (
                <LooperPositionsTabs
                  tab={tab}
                  openCount={count}
                  onChange={(next) => {
                    setSelectedTab(next)
                    setIsOpen(true)
                  }}
                />
              ) : (
                <Flex align="center" gap="base">
                  <Text as="h2" font="primary" fs="base" fw={500}>
                    {t("common:myPositions")}
                  </Text>
                  {hasPositions && hasOpenPositions && (
                    <SCountBadge>{count}</SCountBadge>
                  )}
                </Flex>
              )}
              {canFold && (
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
      {!isClosedTabOpen && (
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
              totalPnlPercent={summary.totalPnlPercent}
              totalPnl={isOpen ? summary.totalPnl : undefined}
              hasRewards={hasOpenPositions}
            />
          )}
        </SFoldArea>
      )}
      <CollapsibleRoot open={hasPositions && isOpen}>
        <CollapsibleContent>
          {tab === "closed" ? (
            <Stack gap="base" p="l">
              {closed.map((row) => (
                <LooperClosedPositionCard
                  key={row.position.address}
                  row={row}
                />
              ))}
            </Stack>
          ) : (
            <>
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
                        />
                      ),
                    )}
                  </Flex>
                ))}
              </Flex>
            </>
          )}
        </CollapsibleContent>
      </CollapsibleRoot>
    </Paper>
  )
}
