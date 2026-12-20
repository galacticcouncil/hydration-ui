import NoPositions from "@galacticcouncil/ui/assets/images/NoPositions.png"
import {
  Box,
  Button,
  Chip,
  CollapsibleContent,
  CollapsibleRoot,
  CollapsibleTrigger,
  Paper,
  Stack,
  Text,
} from "@galacticcouncil/ui/components"
import { useEvmAddress } from "@galacticcouncil/web3-connect"
import { Link } from "@tanstack/react-router"
import { FC, useState } from "react"
import { useTranslation } from "react-i18next"

import { EmptyState } from "@/components/EmptyState"
import { LINKS } from "@/config/navigation"
import { useDataTableUrlSorting } from "@/hooks/useDataTableUrlSorting"
import { PortfolioLooperSkeleton } from "@/modules/portfolio/looper/PortfolioLooperSkeleton"
import { PortfolioLooperSummary } from "@/modules/portfolio/looper/PortfolioLooperSummary"
import { PortfolioLooperTable } from "@/modules/portfolio/looper/PortfolioLooperTable"
import { PortfolioChainHeader } from "@/modules/portfolio/overview/PortfolioChainHeader"
import { SPortfolioPaper } from "@/modules/portfolio/overview/PortfolioOverview.styled"
import {
  type LooperPositionAction,
  LooperPositionModals,
} from "@/modules/strategies/looper/components/ManagePosition/LooperPositionModals"
import { LooperRewardsClaim } from "@/modules/strategies/looper/components/Rewards/LooperRewardsClaim"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { useLooperPositionSections } from "@/modules/strategies/looper/hooks/useLooperPositionSections"
import { useLooperPositionWrites } from "@/modules/strategies/looper/hooks/useLooperPositionWrites"

export const PortfolioLooper: FC = () => {
  const { t } = useTranslation(["wallet", "strategies", "common"])
  const evmAddress = useEvmAddress()
  const { sections, summary, isLoaded } = useLooperPositionSections()
  const writes = useLooperPositionWrites()
  const sortingProps = useDataTableUrlSorting("/portfolio/looper", "sort")
  const [modal, setModal] = useState<{
    action: LooperPositionAction
    position: LooperPosition
  } | null>(null)

  const [hasLoaded, setHasLoaded] = useState(isLoaded)
  if (isLoaded && !hasLoaded) setHasLoaded(true)

  if (evmAddress && !hasLoaded) return <PortfolioLooperSkeleton />

  const modalRow = sections
    .flatMap(({ rows }) => rows)
    .find(({ position }) => position.id === modal?.position.id)

  return (
    <Stack gap="l">
      <Text as="h2" font="primary" fs="h7" fw={500}>
        {t("looper.title")}
      </Text>

      {sections.length ? (
        <SPortfolioPaper>
          <PortfolioLooperSummary summary={summary} />
          {sections.map(({ kind, rows, netValueUsd }) => (
            <CollapsibleRoot key={kind} defaultOpen>
              <CollapsibleTrigger asChild>
                <PortfolioChainHeader
                  isExpandable
                  isLoading={false}
                  name={t(`strategies:looper.positions.${kind}`)}
                  badge={
                    <Chip size="extra-small" rounded>
                      {rows.length}
                    </Chip>
                  }
                  totalDisplay={t("common:currency", { value: netValueUsd })}
                />
              </CollapsibleTrigger>
              <CollapsibleContent
                forceMount
                animationDurationMs={400}
                sx={{ overflow: "hidden" }}
              >
                <Box sx={{ minHeight: 0 }}>
                  <PortfolioLooperTable
                    kind={kind}
                    rows={rows}
                    sortingProps={sortingProps}
                    isExiting={
                      writes.withdraw.isPending || writes.close.isPending
                    }
                    onAction={setModal}
                  />
                </Box>
              </CollapsibleContent>
            </CollapsibleRoot>
          ))}
        </SPortfolioPaper>
      ) : (
        <>
          <LooperRewardsClaim variant="section" />
          <Paper>
            <EmptyState
              image={NoPositions}
              header={t("looper.emptyState.header")}
              description={t("looper.emptyState.description")}
              action={
                <Button variant="secondary" asChild>
                  <Link to={LINKS.strategiesLooper}>
                    {t("looper.emptyState.cta")}
                  </Link>
                </Button>
              }
            />
          </Paper>
        </>
      )}

      {modal && modalRow && (
        <LooperPositionModals
          action={modal.action}
          positionAtOpen={modal.position}
          row={modalRow}
          writes={writes}
          onClose={() => setModal(null)}
        />
      )}
    </Stack>
  )
}
