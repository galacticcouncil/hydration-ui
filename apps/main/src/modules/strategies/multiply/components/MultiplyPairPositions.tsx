import { Ellipsis } from "@galacticcouncil/ui/assets/icons"
import {
  Button,
  Chip,
  CollapsibleContent,
  CollapsibleRoot,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Flex,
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
import {
  ArrowUpFromLine,
  ChartLine,
  ChevronDown,
  SlidersHorizontal,
  X,
} from "lucide-react"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { formatUnits } from "viem"

import { AssetLogo } from "@/components/AssetLogo"
import {
  HealthFactorNumber,
  HF_UNBOUNDED,
} from "@/modules/money-market/health-factor/HealthFactorNumber"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { SMenuLabelText } from "@/modules/strategies/multiply/components/MenuLabelText.styled"
import { MultiplyAmountModal } from "@/modules/strategies/multiply/components/MultiplyAmountModal"
import { MultiplyCloseModal } from "@/modules/strategies/multiply/components/MultiplyCloseModal"
import {
  POSITION_ROW_BREAKPOINT,
  POSITION_ROW_COLUMNS,
  SDetails,
  SPnlToggle,
  SPositionHeader,
  SPositionValue,
  SStats,
} from "@/modules/strategies/multiply/components/MultiplyPairPositions.styled"
import { stallKey } from "@/modules/strategies/multiply/components/MultiplyPairPositions.utils"
import { statusVariant } from "@/modules/strategies/multiply/components/MultiplyPairPositions.utils"
import { MultiplyPnlHistoryModal } from "@/modules/strategies/multiply/components/MultiplyPnlHistoryModal"
import { MultiplyPositionDepositModal } from "@/modules/strategies/multiply/components/MultiplyPositionDepositModal"
import { SChevron } from "@/modules/strategies/multiply/components/MultiplyPositionsCard.styled"
import { LOOP_KINDS } from "@/modules/strategies/multiply/components/MultiplyPositionsCard.utils"
import { MultiplyProgress } from "@/modules/strategies/multiply/components/MultiplyProgress"
import { MultiplyTradeLimitModal } from "@/modules/strategies/multiply/components/MultiplyTradeLimitModal"
import { MultiplyWithdrawSummary } from "@/modules/strategies/multiply/components/MultiplyWithdrawSummary"
import { NetApyValue } from "@/modules/strategies/multiply/components/NetApyValue"
import { Ladder } from "@/modules/strategies/multiply/config/abi"
import { WAD_DECIMALS } from "@/modules/strategies/multiply/config/constants"
import {
  findLoopGroup,
  isNamedGroup,
  type MultiplyPair,
} from "@/modules/strategies/multiply/config/pairs"
import { type MultiplyPosition } from "@/modules/strategies/multiply/hooks/useMultiplyPositions"
import { useMultiplyPositionWrites } from "@/modules/strategies/multiply/hooks/useMultiplyPositionWrites"
import {
  type PositionPrime,
  useMultiplyRewards,
} from "@/modules/strategies/multiply/hooks/useMultiplyRewards"
import { usePositionCostBases } from "@/modules/strategies/multiply/hooks/usePositionPnlHistory"
import { getPositionSupplyApy } from "@/modules/strategies/multiply/utils/apy"
import { type PnlUnit } from "@/modules/strategies/multiply/utils/pnl"
import {
  getDirectionalPnl,
  pnlColor,
  pnlPercent,
  toShownPnl,
} from "@/modules/strategies/multiply/utils/pnl"
import {
  type CostStep,
  toCostUsd,
} from "@/modules/strategies/multiply/utils/pnlHistory"
import { getNetApy } from "@/modules/strategies/multiply/utils/projection"
import {
  getMultiplyPositionStatus,
  getMultiplyProgress,
  holdPeakProgress,
  isRungExpired,
} from "@/modules/strategies/multiply/utils/status"
import { getShownLeverage } from "@/modules/strategies/multiply/utils/trade"
import { scaleHuman } from "@/utils/formatting"

type ModalKind = "deposit" | "withdraw" | "close" | "tradeLimit" | "pnlHistory"

type MultiplyPairPositionsProps = {
  // the section the position is listed under
  kind: (typeof LOOP_KINDS)[number]
  pnlUnit: PnlUnit
  onPnlUnitToggle: () => void
  pair: MultiplyPair
  positions: MultiplyPosition[]
  collateralPriceUsd: number
  debtPriceUsd: number
  supplyApy: number | null
  supplyApyWithoutProgram: number | null
  borrowApy: number | null
}

export const MultiplyPairPositions: React.FC<MultiplyPairPositionsProps> = ({
  pair,
  positions,
  collateralPriceUsd,
  debtPriceUsd,
  supplyApy,
  supplyApyWithoutProgram,
  borrowApy,
  pnlUnit,
  kind,
  onPnlUnitToggle,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const writes = useMultiplyPositionWrites(pair)
  const display = useResolveAssetDisplay()
  const { byAddress, prime } = useMultiplyRewards()
  const [openIds, setOpenIds] = useState<Set<bigint>>(new Set())
  const [modal, setModal] = useState<{
    kind: ModalKind
    position: MultiplyPosition
  } | null>(null)

  const collateral = display(pair.collateralAssetId)
  const debt = display(pair.debtAssetId)
  const feeAsset = display(pair.feeAssetId)
  const group = findLoopGroup(pair.collateralAssetId, pair.debtAssetId)
  // a short's size is what it owes, not the collateral it holds
  const isShort = isNamedGroup(group) && group.name === "short"
  const isDirectional = kind === "directional"
  // PnL counts the deposits at the price they were made at, where that can
  // differ from today's: a short's collateral is a stablecoin, and `pnl()` does
  const hasDepositPrice = isDirectional && !isShort
  const costBases = usePositionCostBases(positions, hasDepositPrice)
  const pairLabel = isNamedGroup(group)
    ? `${t(`multiply.group.${group.name}`)} · ${collateral.symbol}/${debt.symbol}`
    : `${collateral.symbol}/${debt.symbol}`
  const isExiting = writes.withdraw.isPending || writes.close.isPending

  const amount = (value: bigint) => formatUnits(value, collateral.decimals)
  const leverage = (wad: bigint) => Number(formatUnits(wad, WAD_DECIMALS))

  // null until the deposit prices it needs are known
  const getPnl = (position: MultiplyPosition, costs?: CostStep[]) => {
    if (!hasDepositPrice) {
      const pnl = Number(amount(position.pnl))
      return {
        usd: pnl * collateralPriceUsd,
        percent: pnlPercent(pnl, Number(amount(position.principal))),
      }
    }
    if (!costs || !collateralPriceUsd) return null
    return getDirectionalPnl(
      Number(amount(position.nav)) * collateralPriceUsd,
      toCostUsd(costs.at(-1), collateral.decimals),
    )
  }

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

  // what the programme pays this position: its daily share, or why not
  const getPrimeStat = (
    { status, accruingToday, forward }: PositionPrime,
    { symbol, decimals }: { symbol: string; decimals: number },
  ) => {
    const amount = (raw: bigint) => ({
      value: scaleHuman(raw, decimals),
      symbol,
    })
    const claimable =
      forward > 0n
        ? t("multiply.rewards.prime.claimable", amount(forward))
        : undefined

    switch (status?.kind) {
      case "earning":
      case "pendingSnapshot":
        return {
          value: t("multiply.rewards.prime.perDay", amount(accruingToday)),
          bottom:
            status.kind === "pendingSnapshot"
              ? t("multiply.rewards.prime.pendingSnapshot")
              : claimable,
        }
      case "notEarning":
        return {
          value: t("multiply.rewards.prime.notEarning"),
          bottom:
            status.reason === "hollar_debt"
              ? t("multiply.rewards.prime.reason.hollarDebt")
              : t("multiply.rewards.prime.reason.excluded"),
        }
      // a collateral the programme doesn't pay on, or no fresh snapshot
      default:
        return claimable ? { value: claimable, bottom: undefined } : undefined
    }
  }

  return (
    <>
      {positions.map((position, i) => {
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
        const principal = Number(amount(position.principal))
        const pnl = getPnl(position, costBases[i]?.data)
        const positionPrime = byAddress.get(position.address)?.prime
        // without the programme's rate where it excludes this position
        const positionSupplyApy = getPositionSupplyApy(
          { supplyApy, supplyApyWithoutProgram },
          positionPrime?.status,
        )
        const netApy =
          positionSupplyApy !== null && borrowApy !== null
            ? getNetApy(current, positionSupplyApy, borrowApy)
            : null
        const reason =
          status !== "paused"
            ? null
            : isRungExpired(position, now)
              ? t("multiply.stall.expired")
              : t(`multiply.stall.${stallKey(position.stalled)}`)

        const isBusy = status !== "active" && status !== "paused"
        const canDeposit = position.ladder === Ladder.None
        // Aave reports uint256.max when there is no debt
        const hf =
          position.healthFactor >= 2n ** 255n
            ? HF_UNBOUNDED
            : formatUnits(position.healthFactor, WAD_DECIMALS)

        const statusChip =
          progress !== null ? (
            <MultiplyProgress
              // a ramp climbs to target and a close falls to 1×, so a new
              // ladder starts a fresh bar instead of counting from the old one
              key={status}
              label={t(`multiply.status.${status}`)}
              progress={progress}
              leverage={getShownLeverage(pair, current)}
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

        const cur = (value: number, symbol: string, signed = false) =>
          t("common:currency", {
            prefix: signed && value > 0 ? "+" : "",
            value,
            symbol,
          })
        const primeStat =
          prime && positionPrime
            ? getPrimeStat(positionPrime, prime)
            : undefined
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
                        <SPositionValue>
                          <Text
                            fs="p4"
                            fw={500}
                            lh={1}
                            color={getToken("text.high")}
                          >
                            {isShort
                              ? cur(debtAmount, debt.symbol)
                              : cur(size, collateral.symbol)}
                          </Text>
                          {isNamedGroup(group) && (
                            <Chip
                              variant={group.name === "long" ? "green" : "red"}
                              rounded
                              size="extra-small"
                            >
                              {t(`multiply.group.${group.name}`)}
                            </Chip>
                          )}
                          <Text fs="p6" lh={1} color={getToken("text.low")}>
                            {t("common:currency", {
                              value: isShort
                                ? debtAmount * debtPriceUsd
                                : size * collateralPriceUsd,
                            })}
                          </Text>
                        </SPositionValue>
                        {status === "paused" && statusChip}
                      </Flex>
                    </Stack>
                  }
                  // one column: the stats spread evenly between the value and the actions
                  columns={1}
                  breakpoint={POSITION_ROW_BREAKPOINT}
                  rowColumns={POSITION_ROW_COLUMNS}
                  stats={
                    <SStats>
                      <ValueStats
                        wrap
                        size="small"
                        font="secondary"
                        label={t("multiply.positions.pnl")}
                        isLoading={hasDepositPrice && costBases[i]?.isPending}
                        customValue={
                          <Flex align="center" gap="xs">
                            <SPnlToggle
                              type="button"
                              title={
                                pnlUnit === "usd"
                                  ? t("multiply.positions.pnlShowPercent")
                                  : t("multiply.positions.pnlShowUsd")
                              }
                              onClick={(e) => {
                                e.stopPropagation()
                                onPnlUnitToggle()
                              }}
                              onKeyDown={(e) => e.stopPropagation()}
                            >
                              {!pnl ? (
                                <Text fs="p3" fw={500} lh={1}>
                                  {t("common:notAvailable")}
                                </Text>
                              ) : pnlUnit === "usd" ? (
                                <Text fs="p3" fw={500} lh={1}>
                                  {t("common:currency", toShownPnl(pnl.usd))}
                                </Text>
                              ) : (
                                <Text
                                  fs="p3"
                                  fw={500}
                                  lh={1}
                                  color={pnlColor(pnl.percent)}
                                >
                                  {t("common:percent", toShownPnl(pnl.percent))}
                                </Text>
                              )}
                            </SPnlToggle>
                            {isDirectional && (
                              <Button
                                variant="ghost"
                                size="micro"
                                icon={ChartLine}
                                aria-label={t("multiply.pnlHistory.show")}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setModal({ kind: "pnlHistory", position })
                                }}
                                onKeyDown={(e) => e.stopPropagation()}
                              />
                            )}
                          </Flex>
                        }
                      />
                      {stat(
                        t("multiply.open.netApy"),
                        netApy !== null &&
                          positionSupplyApy !== null &&
                          borrowApy !== null ? (
                          <NetApyValue
                            leverage={current}
                            collateral={collateral}
                            debt={debt}
                            supplyApy={positionSupplyApy}
                            borrowApy={borrowApy}
                            netApy={netApy}
                          />
                        ) : (
                          t("common:notAvailable")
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
                                    aria-label={t("common:actions")}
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
                                        setModal({
                                          kind: "tradeLimit",
                                          position,
                                        })
                                      }
                                    >
                                      <MenuItemIcon
                                        component={SlidersHorizontal}
                                      />
                                      <MenuItemLabel>
                                        <SMenuLabelText>
                                          {t("multiply.tradeLimit.title")}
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
                <SDetails>
                  <div>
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
                      t("multiply.positions.leverage"),
                      t("cards.multiply.leverage", {
                        value: getShownLeverage(pair, current),
                      }),
                      t("multiply.positions.target", {
                        value: t("cards.multiply.leverage", {
                          value: getShownLeverage(pair, target),
                        }),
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
                      t("common:tradeLimit"),
                      <Flex as="span" align="center" gap="s">
                        {t("common:percent", {
                          value: position.slippageBps / 100,
                        })}
                        <Button
                          size="micro"
                          uppercase
                          outline
                          variant="accent"
                          onClick={() =>
                            setModal({ kind: "tradeLimit", position })
                          }
                        >
                          {t("common:edit")}
                        </Button>
                      </Flex>,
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
                    {prime &&
                      primeStat &&
                      stat(
                        t("multiply.rewards.prime.title", {
                          symbol: prime.symbol,
                        }),
                        primeStat.value,
                        primeStat.bottom,
                      )}
                  </div>
                </SDetails>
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
          onSubmit={(input) => {
            writes.deposit.mutate({ position: modal.position, ...input })
            setModal(null)
          }}
          onClose={() => setModal(null)}
        />
      )}

      {modal?.kind === "withdraw" && (
        <MultiplyAmountModal
          title={t("multiply.withdraw.title", { pair: pairLabel })}
          cta={t("common:withdraw")}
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
      {modal?.kind === "tradeLimit" && (
        <MultiplyTradeLimitModal
          position={modal.position}
          isPending={writes.setTradeLimit.isPending}
          onSubmit={(slippage) => {
            writes.setTradeLimit.mutate({ position: modal.position, slippage })
            setModal(null)
          }}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.kind === "pnlHistory" && (
        <MultiplyPnlHistoryModal
          title={pairLabel}
          pair={pair}
          // the latest read, so the live figures keep matching the card
          position={
            positions.find(({ id }) => id === modal.position.id) ??
            modal.position
          }
          collateral={collateral}
          debt={debt}
          collateralPriceUsd={collateralPriceUsd}
          unit={pnlUnit}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.kind === "close" && (
        <MultiplyCloseModal
          pair={pair}
          position={modal.position}
          directionalPnl={
            isDirectional
              ? getPnl(
                  modal.position,
                  costBases[
                    positions.findIndex(({ id }) => id === modal.position.id)
                  ]?.data,
                )
              : undefined
          }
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
