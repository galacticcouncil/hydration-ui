import { Ellipsis } from "@galacticcouncil/ui/assets/icons"
import {
  Amount,
  Button,
  Chip,
  ChipProps,
  CollapsibleContent,
  CollapsibleRoot,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Flex,
  Grid,
  Icon,
  LoadingButton,
  MenuItemIcon,
  MenuItemLabel,
  MenuSelectionItem,
  Paper,
  PositionCard,
  Separator,
  Stack,
  Text,
  Tooltip,
  ValueStats,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { ArrowUpFromLine, ChevronDown, X } from "lucide-react"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { formatUnits } from "viem"

import { AssetLogo } from "@/components/AssetLogo"
import { HealthFactorNumber } from "@/modules/money-market/health-factor/HealthFactorNumber"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { MultiplyAmountModal } from "@/modules/strategies/multiply/components/MultiplyAmountModal"
import { MultiplyCloseModal } from "@/modules/strategies/multiply/components/MultiplyCloseModal"
import { MultiplyLiquidation } from "@/modules/strategies/multiply/components/MultiplyLiquidation"
import { SMenuLabelText } from "@/modules/strategies/multiply/components/MultiplyPairs.styled"
import { MultiplyPositionDepositModal } from "@/modules/strategies/multiply/components/MultiplyPositionDepositModal"
import {
  SChevron,
  SPositionHeader,
  SStats,
  STAT_COLUMN_WIDTH,
} from "@/modules/strategies/multiply/components/MultiplyPositionsCard.styled"
import { MultiplyProgress } from "@/modules/strategies/multiply/components/MultiplyProgress"
import { MultiplyRewardsClaim } from "@/modules/strategies/multiply/components/MultiplyRewardsClaim"
import { apyColor } from "@/modules/strategies/multiply/components/MultiplyStat"
import { MultiplyWithdrawSummary } from "@/modules/strategies/multiply/components/MultiplyWithdrawSummary"
import { Ladder, Stall } from "@/modules/strategies/multiply/config/abi"
import {
  findLoopGroup,
  isNamedGroup,
  isStableAsset,
  type MultiplyPair,
  USD_PEGGED,
} from "@/modules/strategies/multiply/config/pairs"
import { useMultiplyPairsMetrics } from "@/modules/strategies/multiply/hooks/useMultiplyPairMetrics"
import {
  type MultiplyPosition,
  useMultiplyPositions,
} from "@/modules/strategies/multiply/hooks/useMultiplyPositions"
import { useMultiplyPositionWrites } from "@/modules/strategies/multiply/hooks/useMultiplyPositionWrites"
import { useMultiplyRewards } from "@/modules/strategies/multiply/hooks/useMultiplyRewards"
import { getLoopKind } from "@/modules/strategies/multiply/utils/loops"
import {
  getLiquidationDisplay,
  getNetApy,
} from "@/modules/strategies/multiply/utils/projection"
import {
  getMultiplyPositionStatus,
  getMultiplyProgress,
  holdPeakProgress,
  isRungExpired,
  type MultiplyPositionStatus,
} from "@/modules/strategies/multiply/utils/status"

const WAD_DECIMALS = 18
// Aave reports uint256.max when there is no debt.
const NO_DEBT_HF = "-1"

const statusVariant: Record<MultiplyPositionStatus, ChipProps["variant"]> = {
  active: "green",
  building: "blue",
  withdrawing: "cyan",
  closing: "amber",
  paused: "orange",
}

const stallKey = (stall: Stall) => {
  const name = Stall[stall]
  return `${name.charAt(0).toLowerCase()}${name.slice(1)}` as
    | "aaveRefused"
    | "intentRejected"
    | "intentTooSmall"
    | "insufficientHeadroom"
    | "tailUnfunded"
    | "returned"
    | "cancelled"
    | "feeBudgetLow"
}

const LOOP_KINDS = ["yield", "directional"] as const

type ModalKind = "deposit" | "withdraw" | "close"

export const MultiplyPositionsCard: React.FC = () => {
  const { t } = useTranslation("strategies")
  const { data: positions = [] } = useMultiplyPositions()
  const { positions: rewarded } = useMultiplyRewards()
  // the positions' own pairs, not the list's rows: a group row shows only its best pair
  const pairs = useMultiplyPairsMetrics([
    ...new Map(positions.map((p) => [p.pair.slug, p.pair])).values(),
  ])

  // a closed position leaves the list, but its rewards are still claimed here
  if (!positions.length && !rewarded.length) return null

  return (
    <Paper>
      <Flex justify="space-between" align="center" gap="m" p="l" wrap>
        <Text as="h2" font="primary" fs="base" fw={500}>
          {t("multiply.positions.title")}
        </Text>
        <MultiplyRewardsClaim />
      </Flex>
      {positions.length > 0 && <Separator />}
      <Flex direction="column" gap="l" p={positions.length ? "m" : 0}>
        {LOOP_KINDS.map((kind) => {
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
          if (!rows.length) return null
          return (
            <Flex key={kind} direction="column" gap="m">
              <Text as="h3" font="primary" fs="p2" fw={500}>
                {t(`multiply.positions.${kind}`)}
              </Text>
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
                    positions={pairPositions}
                    collateralPriceUsd={Number(
                      collateralReserve?.priceInUsd ?? 0,
                    )}
                    debtPriceUsd={Number(debtReserve?.priceInUsd ?? 0)}
                    supplyApy={data?.supplyApy ?? null}
                    borrowApy={data?.borrowApy ?? null}
                  />
                ),
              )}
            </Flex>
          )
        })}
      </Flex>
    </Paper>
  )
}

type MultiplyPairPositionsProps = {
  pair: MultiplyPair
  positions: MultiplyPosition[]
  collateralPriceUsd: number
  debtPriceUsd: number
  supplyApy: number | null
  borrowApy: number | null
}

const MultiplyPairPositions: React.FC<MultiplyPairPositionsProps> = ({
  pair,
  positions,
  collateralPriceUsd,
  debtPriceUsd,
  supplyApy,
  borrowApy,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const writes = useMultiplyPositionWrites(pair)
  const display = useResolveAssetDisplay()
  const [openIds, setOpenIds] = useState<Set<bigint>>(new Set())
  const [modal, setModal] = useState<{
    kind: ModalKind
    position: MultiplyPosition
  } | null>(null)

  const collateral = display(pair.collateralAssetId)
  const debt = display(pair.debtAssetId)
  const feeAsset = display(pair.feeAssetId)
  const group = findLoopGroup(pair.collateralAssetId, pair.debtAssetId)
  const pairLabel = isNamedGroup(group)
    ? `${t(`multiply.group.${group.name}`)} · ${collateral.symbol}/${debt.symbol}`
    : `${collateral.symbol}/${debt.symbol}`
  const isExiting = writes.withdraw.isPending || writes.close.isPending

  const amount = (value: bigint) => formatUnits(value, collateral.decimals)
  const leverage = (wad: bigint) => Number(formatUnits(wad, WAD_DECIMALS))

  const stat = (label: string, value: React.ReactNode, bottom?: string) => (
    <ValueStats
      wrap
      size="small"
      font="secondary"
      label={label}
      customValue={
        <Text fs="p3" fw={500} lh={1}>
          {value}
        </Text>
      }
      bottomLabel={bottom}
    />
  )

  return (
    <>
      {positions.map((position) => {
        const now = Date.now()
        const status = getMultiplyPositionStatus(position, now)
        const current = leverage(position.leverage)
        const target = leverage(position.targetLeverage)
        const rawProgress = getMultiplyProgress(status, current, target)
        const progress = holdPeakProgress(
          position.address,
          position.ladder,
          rawProgress,
        )
        const nav = Number(amount(position.nav))
        // the collateral held; leverage is collateral / net value
        const size = nav * current
        // what the debt is worth in collateral is what separates size from net value
        const debtAmount =
          debtPriceUsd > 0
            ? ((size - nav) * collateralPriceUsd) / debtPriceUsd
            : 0
        const pnl = Number(amount(position.pnl))
        const principal = Number(amount(position.principal))
        const netApy =
          supplyApy !== null && borrowApy !== null
            ? getNetApy(current, supplyApy, borrowApy)
            : null
        const reason =
          status !== "paused"
            ? null
            : isRungExpired(position, now)
              ? t("multiply.stall.expired")
              : t(`multiply.stall.${stallKey(position.stalled)}`)

        const isBusy = status !== "active" && status !== "paused"
        const canDeposit = position.ladder === Ladder.None
        const hf =
          position.healthFactor >= 2n ** 255n
            ? NO_DEBT_HF
            : formatUnits(position.healthFactor, WAD_DECIMALS)
        // from the live HF; null with no debt, so the stat shows "-"
        const liquidation = getLiquidationDisplay({
          healthFactor: hf === NO_DEBT_HF ? 0 : Number(hf),
          collateralPriceUsd,
          debtPriceUsd,
          collateralStable: isStableAsset(pair.collateralAssetId),
          debtStable: isStableAsset(pair.debtAssetId),
        })

        const statusChip =
          progress !== null ? (
            <MultiplyProgress
              // a ramp climbs to target and a close falls to 1×, so a new
              // ladder starts a fresh bar instead of counting from the old one
              key={status}
              label={t(`multiply.status.${status}`)}
              progress={progress}
              leverage={current}
            />
          ) : (
            <Chip variant={statusVariant[status]} rounded size="small">
              {t(`multiply.status.${status}`)}
              {/* preventDefault keeps the click from toggling the card */}
              {reason && (
                <Tooltip
                  text={reason}
                  preventDefault
                  iconColor="currentColor"
                />
              )}
            </Chip>
          )

        const pnlPercent = t("common:percent", {
          prefix: pnl > 0 ? "+" : "",
          value: principal > 0 ? (pnl / principal) * 100 : 0,
        })
        const cur = (value: number, symbol: string, signed = false) =>
          t("common:currency", {
            prefix: signed && value > 0 ? "+" : "",
            value,
            symbol,
          })
        const isOpen = openIds.has(position.id)
        const toggle = () =>
          setOpenIds((ids) => {
            const next = new Set(ids)
            if (!next.delete(position.id)) next.add(position.id)
            return next
          })

        return (
          <CollapsibleRoot
            key={position.id.toString()}
            open={isOpen}
            onOpenChange={toggle}
          >
            <Paper bg="dim" shadow={false} borderRadius="m">
              <SPositionHeader
                role="button"
                tabIndex={0}
                aria-expanded={isOpen}
                onClick={toggle}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" && e.key !== " ") return
                  e.preventDefault()
                  toggle()
                }}
              >
                <PositionCard
                  logo={
                    <AssetLogo
                      id={[collateral.logoId, debt.logoId]}
                      size="medium"
                      collapsed
                    />
                  }
                  symbol={
                    <Stack gap="xs">
                      <Flex align="center" gap="xl">
                        <Amount
                          value={t("common:currency", {
                            value: size,
                            symbol: collateral.symbol,
                          })}
                          displayValue={t("common:currency", {
                            value: size * collateralPriceUsd,
                          })}
                        />
                        {status === "paused" && statusChip}
                      </Flex>
                    </Stack>
                  }
                  // one column: the stats spread evenly between the value and the actions
                  columns={1}
                  stats={
                    <SStats>
                      <ValueStats
                        wrap
                        size="small"
                        font="secondary"
                        label={t("multiply.positions.pnl")}
                        customValue={
                          <Text fs="p3" fw={500} lh={1}>
                            {cur(pnl, collateral.symbol, true)}{" "}
                            <Text
                              as="span"
                              color={
                                pnl > 0
                                  ? getToken("accents.success.emphasis")
                                  : pnl < 0
                                    ? getToken("accents.danger.emphasis")
                                    : undefined
                              }
                            >
                              ({pnlPercent})
                            </Text>
                          </Text>
                        }
                      />
                      {stat(
                        t("multiply.open.netApy"),
                        netApy !== null ? (
                          <Text as="span" color={apyColor(netApy)}>
                            {t("common:percent", { value: netApy * 100 })}
                          </Text>
                        ) : (
                          "-"
                        ),
                      )}
                    </SStats>
                  }
                  cta={
                    <Flex align="center" gap="m">
                      {/* the actions act on their own, not on the card */}
                      <Flex
                        align="center"
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}
                      >
                        {isBusy ? (
                          statusChip
                        ) : (
                          <Flex gap="s" align="center">
                            {status === "paused" && (
                              <LoadingButton
                                size="small"
                                isLoading={writes.resume.isPending}
                                onClick={() => writes.resume.mutate(position)}
                              >
                                {t("multiply.action.resume")}
                              </LoadingButton>
                            )}
                            {canDeposit && (
                              <Button
                                variant="secondary"
                                size="small"
                                onClick={() =>
                                  setModal({ kind: "deposit", position })
                                }
                              >
                                {t("common:add")}
                              </Button>
                            )}
                            {/* a paused rung still in flight must be resumed first */}
                            {position.pendingKind === 0 && (
                              <DropdownMenu modal={false}>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    variant="tertiary"
                                    outline
                                    size="small"
                                    icon={Ellipsis}
                                    disabled={isExiting}
                                  />
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" size="small">
                                  <DropdownMenuItem asChild>
                                    <MenuSelectionItem
                                      variant="filterLink"
                                      onClick={() =>
                                        setModal({ kind: "withdraw", position })
                                      }
                                    >
                                      <MenuItemIcon
                                        component={ArrowUpFromLine}
                                      />
                                      <MenuItemLabel>
                                        <SMenuLabelText>
                                          {t("common:withdraw")}
                                        </SMenuLabelText>
                                      </MenuItemLabel>
                                    </MenuSelectionItem>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem asChild>
                                    <MenuSelectionItem
                                      variant="filterLink"
                                      onClick={() =>
                                        setModal({ kind: "close", position })
                                      }
                                    >
                                      <MenuItemIcon component={X} />
                                      <MenuItemLabel>
                                        <SMenuLabelText>
                                          {t("common:close")}
                                        </SMenuLabelText>
                                      </MenuItemLabel>
                                    </MenuSelectionItem>
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            )}
                          </Flex>
                        )}
                      </Flex>
                      <SChevron isOpen={isOpen} aria-hidden>
                        <Icon component={ChevronDown} size="m" />
                      </SChevron>
                    </Flex>
                  }
                />
              </SPositionHeader>
              <CollapsibleContent>
                <Separator />
                {/* fit the card, not the viewport: it shares the row with the open form */}
                <Grid
                  columnWidth={STAT_COLUMN_WIDTH}
                  repeat="fill"
                  gap="l"
                  p="l"
                >
                  {stat(
                    t("multiply.details.collateral"),
                    cur(size, collateral.symbol),
                    t("common:currency", {
                      value: size * collateralPriceUsd,
                    }),
                  )}
                  {stat(
                    t("multiply.details.debt"),
                    cur(debtAmount, debt.symbol),
                    t("common:currency", {
                      value: debtAmount * debtPriceUsd,
                    }),
                  )}
                  {stat(
                    t("common:healthFactor"),
                    <HealthFactorNumber value={hf} />,
                  )}
                  {stat(
                    t("multiply.open.liquidationPrice"),
                    liquidation ? (
                      <MultiplyLiquidation
                        liquidation={liquidation}
                        collateral={collateral.symbol}
                        debt={debt.symbol}
                      />
                    ) : (
                      "-"
                    ),
                  )}
                  {stat(
                    t("multiply.positions.leverage"),
                    t("cards.multiply.leverage", { value: current }),
                    t("multiply.positions.target", {
                      value: t("cards.multiply.leverage", { value: target }),
                    }),
                  )}
                  {stat(
                    t("multiply.positions.netValue"),
                    cur(nav, collateral.symbol),
                    t("common:currency", { value: nav * collateralPriceUsd }),
                  )}
                  {stat(
                    t("multiply.positions.deposited"),
                    cur(principal, collateral.symbol),
                  )}
                  {stat(
                    t("multiply.open.feeBudget"),
                    cur(
                      Number(
                        formatUnits(position.feeBudget, feeAsset.decimals),
                      ),
                      feeAsset.symbol,
                    ),
                  )}
                </Grid>
              </CollapsibleContent>
            </Paper>
          </CollapsibleRoot>
        )
      })}

      {modal?.kind === "deposit" && (
        <MultiplyPositionDepositModal
          pair={pair}
          position={modal.position}
          title={t("multiply.deposit.title", { pair: pairLabel })}
          collateralPriceUsd={collateralPriceUsd}
          debtPriceUsd={debtPriceUsd}
          isPending={writes.deposit.isPending}
          onSubmit={(value, withdraw) => {
            writes.deposit.mutate({
              position: modal.position,
              amount: value,
              withdraw,
            })
            setModal(null)
          }}
          onClose={() => setModal(null)}
        />
      )}

      {modal?.kind === "withdraw" && (
        <MultiplyAmountModal
          title={t("multiply.withdraw.title", { pair: pairLabel })}
          cta={t("multiply.withdraw.cta")}
          maxCta={t("multiply.withdraw.maxCta")}
          note={t("multiply.withdraw.note", { symbol: collateral.symbol })}
          maxNote={t("multiply.withdraw.maxNote", { debt: debt.symbol })}
          summary={(value, isMax) => (
            <MultiplyWithdrawSummary
              pair={pair}
              position={modal.position}
              amount={value}
              isMax={isMax}
              collateralPriceUsd={collateralPriceUsd}
              debtPriceUsd={debtPriceUsd}
            />
          )}
          asset={collateral}
          max={amount(modal.position.nav)}
          maxLabel={t("multiply.positions.netValue")}
          priceUsd={collateralPriceUsd}
          isPending={isExiting}
          onSubmit={(value, isMax) => {
            // max is the net value as last read; close() empties the position
            // even after interest has moved it, a withdraw of it could leave dust
            if (isMax) writes.close.mutate(modal.position)
            else
              writes.withdraw.mutate({
                position: modal.position,
                amount: value,
              })
            setModal(null)
          }}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.kind === "close" && (
        <MultiplyCloseModal
          pair={pair}
          position={modal.position}
          collateralPriceUsd={collateralPriceUsd}
          debtPriceUsd={debtPriceUsd}
          isPending={writes.close.isPending}
          onSubmit={() => {
            writes.close.mutate(modal.position)
            setModal(null)
          }}
          onClose={() => setModal(null)}
        />
      )}
    </>
  )
}
