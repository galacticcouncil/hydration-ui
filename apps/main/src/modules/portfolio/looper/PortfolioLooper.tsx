import NoPositions from "@galacticcouncil/ui/assets/images/NoPositions.png"
import {
  Box,
  Button,
  Chip,
  Collapsible,
  CollapsibleContent,
  CollapsibleRoot,
  CollapsibleTrigger,
} from "@galacticcouncil/ui/components"
import { useEvmAddress } from "@galacticcouncil/web3-connect"
import { Link } from "@tanstack/react-router"
import { FC, memo, useState } from "react"
import { useTranslation } from "react-i18next"

import { EmptyState } from "@/components/EmptyState"
import { LINKS } from "@/config/navigation"
import { SortingProps } from "@/hooks/useDataTableUrlSorting"
import { type PortfolioLooperAction } from "@/modules/portfolio/looper/PortfolioLooperActions"
import { PortfolioLooperClosedTable } from "@/modules/portfolio/looper/PortfolioLooperClosedTable"
import { PortfolioLooperSkeleton } from "@/modules/portfolio/looper/PortfolioLooperSkeleton"
import { PortfolioLooperTable } from "@/modules/portfolio/looper/PortfolioLooperTable"
import { PortfolioChainHeader } from "@/modules/portfolio/overview/PortfolioChainHeader"
import { SPortfolioChainsList } from "@/modules/portfolio/overview/PortfolioOverview.styled"
import { LooperPositionModals } from "@/modules/strategies/looper/components/ManagePosition/LooperPositionModals"
import { LooperPositionDetailModal } from "@/modules/strategies/looper/components/Positions/LooperPositionDetailModal"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { useLooperPositionSections } from "@/modules/strategies/looper/hooks/useLooperPositionSections"
import { useLooperPositionWrites } from "@/modules/strategies/looper/hooks/useLooperPositionWrites"

type PortfolioLooperProps = {
  readonly sortingProps: SortingProps
}

export const PortfolioLooper: FC<PortfolioLooperProps> = memo(
  ({ sortingProps }) => {
    const { t } = useTranslation(["looper", "common"])
    const evmAddress = useEvmAddress()
    const { sections, closed, isSettled } = useLooperPositionSections()
    const writes = useLooperPositionWrites()
    const [modal, setModal] = useState<{
      action: PortfolioLooperAction
      position: LooperPosition
    } | null>(null)

    const [hasSettled, setHasSettled] = useState(isSettled)
    if (isSettled && !hasSettled) setHasSettled(true)

    if (evmAddress && !hasSettled) return <PortfolioLooperSkeleton />

    const modalRow = sections
      .flatMap(({ rows }) => rows)
      .find(({ position }) => position.id === modal?.position.id)

    return (
      <>
        {sections.length || closed.length ? (
          <SPortfolioChainsList>
            {sections.map(({ kind, rows, netValueUsd }) => (
              <CollapsibleRoot key={kind} defaultOpen>
                <CollapsibleTrigger asChild>
                  <PortfolioChainHeader
                    isExpandable
                    isLoading={false}
                    name={t(`positions.${kind}`)}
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
            {closed.length > 0 && (
              <Collapsible
                trigger={
                  <PortfolioChainHeader
                    isExpandable
                    isLoading={false}
                    name={t("positions.closed")}
                    badge={
                      <Chip variant="slate" size="extra-small" rounded>
                        {closed.length}
                      </Chip>
                    }
                  />
                }
              >
                <PortfolioLooperClosedTable rows={closed} />
              </Collapsible>
            )}
          </SPortfolioChainsList>
        ) : (
          <EmptyState
            sx={{ py: "xxxl" }}
            image={NoPositions}
            header={t("emptyState.header")}
            description={t("emptyState.description")}
            action={
              <Button variant="secondary" asChild>
                <Link to={LINKS.strategiesLooper}>{t("emptyState.cta")}</Link>
              </Button>
            }
          />
        )}

        {modal?.action === "detail" && modalRow && (
          <LooperPositionDetailModal
            row={modalRow}
            writes={writes}
            onClose={() => setModal(null)}
          />
        )}
        {modal && modal.action !== "detail" && modalRow && (
          <LooperPositionModals
            action={modal.action}
            positionAtOpen={modal.position}
            row={modalRow}
            writes={writes}
            onClose={() => setModal(null)}
          />
        )}
      </>
    )
  },
)

PortfolioLooper.displayName = "PortfolioLooper"
