import {
  Button,
  Chip,
  Flex,
  Paper,
  Stack,
  Text,
} from "@galacticcouncil/ui/components"
import { useBreakpoints } from "@galacticcouncil/ui/theme"
import { useEvmAddress, Web3ConnectButton } from "@galacticcouncil/web3-connect"
import { Link, Navigate } from "@tanstack/react-router"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { AddressTag } from "@/components/AddressTag"
import { AssetLogo } from "@/components/AssetLogo"
import { EmptyState } from "@/components/EmptyState"
import { LINKS } from "@/config/navigation"
import { ReserveApyProvider } from "@/modules/money-market/apy/ReserveApyProvider"
import { StrategyHeader } from "@/modules/strategies/components/StrategyHeader"
import { StrategyPageSkeleton } from "@/modules/strategies/components/StrategyPageSkeleton"
import {
  type LooperPositionAction,
  LooperPositionModals,
} from "@/modules/strategies/looper/components/ManagePosition/LooperPositionModals"
import { LooperActivity } from "@/modules/strategies/looper/components/Positions/LooperActivity"
import { LooperClosedPositionContent } from "@/modules/strategies/looper/components/Positions/LooperClosedPositionContent"
import { LooperPnlHistory } from "@/modules/strategies/looper/components/Positions/LooperPnlHistory"
import { LooperPositionActions } from "@/modules/strategies/looper/components/Positions/LooperPositionActions"
import { LooperPositionBadges } from "@/modules/strategies/looper/components/Positions/LooperPositionBadges"
import { LooperPositionDetails } from "@/modules/strategies/looper/components/Positions/LooperPositionDetails"
import { LooperPositionLayout } from "@/modules/strategies/looper/components/Positions/LooperPositionLayout"
import { LooperPositionPair } from "@/modules/strategies/looper/components/Positions/LooperPositionPair"
import { LooperStatusChip } from "@/modules/strategies/looper/components/Shared/LooperStatusChip"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { useLooperPositionSections } from "@/modules/strategies/looper/hooks/useLooperPositionSections"
import { useLooperPositionWrites } from "@/modules/strategies/looper/hooks/useLooperPositionWrites"
import { LooperRewardsProvider } from "@/modules/strategies/looper/hooks/useLooperRewards"
import { useRpcProvider } from "@/providers/rpcProvider"

type LooperPositionPageProps = {
  id: string
}

const LooperPositionPageContent: React.FC<LooperPositionPageProps> = ({
  id,
}) => {
  const { t } = useTranslation("strategies")
  const evmAddress = useEvmAddress()
  const { gte } = useBreakpoints()
  // below md the actions are a fixed bar at the bottom
  const isCompact = !gte("md")
  const { sections, closed, isPositionsLoaded } = useLooperPositionSections({
    pnlPositionId: id,
  })
  const writes = useLooperPositionWrites()
  const [action, setAction] = useState<{
    kind: LooperPositionAction
    position: LooperPosition
  } | null>(null)

  if (!evmAddress) {
    return (
      <Paper>
        <EmptyState
          header={t("looper.positionPage.connect.header")}
          description={t("looper.positionPage.connect.description")}
          action={<Web3ConnectButton requiresHydrationAccount />}
        />
      </Paper>
    )
  }

  const row = sections
    .flatMap(({ rows }) => rows)
    .find(({ position }) => position.id.toString() === id)
  const closedRow = closed.find(({ position }) => position.id.toString() === id)
  const shownRow = row ?? closedRow

  if (!shownRow) {
    if (!isPositionsLoaded) return <StrategyPageSkeleton />

    return (
      <Paper>
        <EmptyState
          header={t("looper.positionPage.notFound.header")}
          description={t("looper.positionPage.notFound.description")}
          action={
            <Button variant="secondary" asChild>
              <Link to={LINKS.strategiesLooper}>
                {t("looper.positionPage.notFound.cta")}
              </Link>
            </Button>
          }
        />
      </Paper>
    )
  }

  const chipSize = isCompact ? "large" : "small"
  const title = `${shownRow.collateral.symbol}/${shownRow.debt.symbol}`
  const logo = (
    <AssetLogo
      id={[shownRow.collateral.logoId, shownRow.debt.logoId]}
      size="large"
      collapsed
    />
  )
  const address = (
    <AddressTag
      fs={isCompact ? "p5" : "p6"}
      label={t("looper.positionPage.position", { id: shownRow.position.id })}
      address={shownRow.position.address}
      linkType="contract"
    />
  )
  const chips = row ? (
    <>
      <LooperPositionBadges row={row} size={chipSize} />
      {row.status !== "active" && (
        <LooperStatusChip
          status={row.status}
          position={row.position}
          size={chipSize}
        />
      )}
    </>
  ) : (
    <>
      {shownRow.side && (
        <Chip
          variant={shownRow.side === "long" ? "green" : "red"}
          rounded
          size={chipSize}
        >
          {t(`looper.group.${shownRow.side}`)}
        </Chip>
      )}
      <Chip variant="slate" rounded size={chipSize}>
        {t("looper.positions.closed")}
      </Chip>
    </>
  )
  const actions = row && (
    <LooperPositionActions
      row={row}
      writes={writes}
      onAction={(kind) => setAction({ kind, position: row.position })}
    />
  )

  return (
    <Stack gap={isCompact ? "xxl" : "xl"}>
      {isCompact ? (
        <StrategyHeader
          logo={logo}
          title={title}
          subtitle={address}
          actions={
            <>
              <Flex align="center" gap="s" wrap>
                {chips}
              </Flex>
              {actions}
            </>
          }
        />
      ) : (
        <Flex align="center" justify="space-between" gap="xxl" pb="m" wrap>
          <Flex gap="base" align="flex-start">
            {logo}
            <Stack>
              {/* the title font sits high in its line, so centering drops the chips */}
              <Flex align="flex-start" gap="base" wrap>
                <Text font="primary" fw={700} fs="p1" lh={1.3}>
                  {title}
                </Text>
                {chips}
              </Flex>
              {address}
            </Stack>
          </Flex>
          {actions}
        </Flex>
      )}
      {row && (
        <LooperPositionLayout
          chart={<LooperPnlHistory row={row} unit="usd" />}
          activity={<LooperActivity row={row} />}
          details={
            <LooperPositionDetails
              row={row}
              onEditTradeLimit={() =>
                setAction({ kind: "tradeLimit", position: row.position })
              }
            />
          }
          pair={<LooperPositionPair pair={row.pair} />}
        />
      )}
      {!row && closedRow && <LooperClosedPositionContent row={closedRow} />}
      {row && action && (
        <LooperPositionModals
          action={action.kind}
          positionAtOpen={action.position}
          row={row}
          writes={writes}
          onClose={() => setAction(null)}
        />
      )}
    </Stack>
  )
}

export const LooperPositionPage: React.FC<LooperPositionPageProps> = ({
  id,
}) => {
  const { featureFlags, isReady } = useRpcProvider()

  if (isReady && !featureFlags.looperEnabled) {
    return <Navigate to="/strategies" />
  }

  return (
    <ReserveApyProvider>
      <LooperRewardsProvider>
        <LooperPositionPageContent id={id} />
      </LooperRewardsProvider>
    </ReserveApyProvider>
  )
}
