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
import { LooperAmountModal } from "@/modules/strategies/looper/components/ManagePosition/LooperAmountModal"
import { LooperCloseModal } from "@/modules/strategies/looper/components/ManagePosition/LooperCloseModal"
import { LooperPositionDepositModal } from "@/modules/strategies/looper/components/ManagePosition/LooperPositionDepositModal"
import { LooperTradeLimitModal } from "@/modules/strategies/looper/components/ManagePosition/LooperTradeLimitModal"
import { LooperWithdrawSummary } from "@/modules/strategies/looper/components/ManagePosition/LooperWithdrawSummary"
import {
  POSITION_ROW_BREAKPOINT,
  POSITION_ROW_COLUMNS,
  SDetails,
  SPnlToggle,
  SPositionHeader,
  SPositionValue,
  SStats,
} from "@/modules/strategies/looper/components/Positions/LooperPairPositions.styled"
import { stallKey } from "@/modules/strategies/looper/components/Positions/LooperPairPositions.utils"
import { statusVariant } from "@/modules/strategies/looper/components/Positions/LooperPairPositions.utils"
import { LooperPnlHistoryModal } from "@/modules/strategies/looper/components/Positions/LooperPnlHistoryModal"
import { SChevron } from "@/modules/strategies/looper/components/Positions/LooperPositionsCard.styled"
import { LOOP_KINDS } from "@/modules/strategies/looper/components/Positions/LooperPositionsCard.utils"
import { LooperProgress } from "@/modules/strategies/looper/components/Positions/LooperProgress"
import { SMenuLabelText } from "@/modules/strategies/looper/components/Shared/MenuLabelText.styled"
import { NetApyValue } from "@/modules/strategies/looper/components/Shared/NetApyValue"
import { Ladder } from "@/modules/strategies/looper/config/abi"
import { WAD_DECIMALS } from "@/modules/strategies/looper/config/constants"
import {
  findLoopGroup,
  isNamedGroup,
  type LooperPair,
} from "@/modules/strategies/looper/config/pairs"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { useLooperPositionWrites } from "@/modules/strategies/looper/hooks/useLooperPositionWrites"
import {
  type PositionPrime,
  useLooperRewards,
} from "@/modules/strategies/looper/hooks/useLooperRewards"
import { usePositionCostBases } from "@/modules/strategies/looper/hooks/usePositionPnlHistory"
import { getPositionSupplyApy } from "@/modules/strategies/looper/utils/apy"
import { type PnlUnit } from "@/modules/strategies/looper/utils/pnl"
import {
  getDirectionalPnl,
  pnlColor,
  pnlPercent,
  toShownPnl,
} from "@/modules/strategies/looper/utils/pnl"
import {
  type CostStep,
  toCostUsd,
} from "@/modules/strategies/looper/utils/pnlHistory"
import { getNetApy } from "@/modules/strategies/looper/utils/projection"
import {
  getLooperPositionStatus,
  getLooperProgress,
  holdPeakProgress,
  isRungExpired,
} from "@/modules/strategies/looper/utils/status"
import { getShownLeverage } from "@/modules/strategies/looper/utils/trade"
import { scaleHuman } from "@/utils/formatting"

type ModalKind = "deposit" | "withdraw" | "close" | "tradeLimit" | "pnlHistory"

type LooperPairPositionsProps = {
  kind: (typeof LOOP_KINDS)[number]
  pnlUnit: PnlUnit
  onPnlUnitToggle: () => void
  pair: LooperPair
  positions: LooperPosition[]
  collateralPriceUsd: number
  debtPriceUsd: number
  supplyApy: number | null
  supplyApyWithoutProgram: number | null
  borrowApy: number | null
}

export const LooperPairPositions: React.FC<LooperPairPositionsProps> = ({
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
  const writes = useLooperPositionWrites(pair)
  const display = useResolveAssetDisplay()
  const { byAddress, prime } = useLooperRewards()
  const [openIds, setOpenIds] = useState<Set<bigint>>(new Set())
  const [modal, setModal] = useState<{
    kind: ModalKind
    position: LooperPosition
  } | null>(null)

  const collateral = display(pair.collateralAssetId)
  const debt = display(pair.debtAssetId)
  const feeAsset = display(pair.feeAssetId)
  const group = findLoopGroup(pair.collateralAssetId, pair.debtAssetId)
  const isShort = isNamedGroup(group) && group.name === "short"
  const isDirectional = kind === "directional"
  const hasDepositPrice = isDirectional && !isShort
  const costBases = usePositionCostBases(positions, hasDepositPrice)
  const pairLabel = isNamedGroup(group)
    ? `${t(`looper.group.${group.name}`)} · ${collateral.symbol}/${debt.symbol}`
    : `${collateral.symbol}/${debt.symbol}`
  const isExiting = writes.withdraw.isPending || writes.close.isPending

  const amount = (value: bigint) => formatUnits(value, collateral.decimals)
  const leverage = (wad: bigint) => Number(formatUnits(wad, WAD_DECIMALS))

  const getPnl = (position: LooperPosition, costs?: CostStep[]) => {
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
        ? t("looper.rewards.prime.claimable", amount(forward))
        : undefined

    switch (status?.kind) {
      case "earning":
      case "pendingSnapshot":
        return {
          value: t("looper.rewards.prime.perDay", amount(accruingToday)),
          bottom:
            status.kind === "pendingSnapshot"
              ? t("looper.rewards.prime.pendingSnapshot")
              : claimable,
        }
      case "notEarning":
        return {
          value: t("looper.rewards.prime.notEarning"),
          bottom:
            status.reason === "hollar_debt"
              ? t("looper.rewards.prime.reason.hollarDebt")
              : t("looper.rewards.prime.reason.excluded"),
        }
      default:
        return claimable ? { value: claimable, bottom: undefined } : undefined
    }
  }

  return (
    <>
      {positions.map((position, i) => {
        const now = Date.now()
        const status = getLooperPositionStatus(position, now)
        const current = leverage(position.leverage)
        const target = leverage(position.targetLeverage)
        const rawProgress = getLooperProgress(status, current, target)
        const progress = holdPeakProgress(
          position.address,
          position.ladder,
          rawProgress,
        )
        const nav = Number(amount(position.nav))
        const size = nav * current
        const debtAmount =
          debtPriceUsd > 0
            ? ((size - nav) * collateralPriceUsd) / debtPriceUsd
            : 0
        const principal = Number(amount(position.principal))
        const pnl = getPnl(position, costBases[i]?.data)
        const positionPrime = byAddress.get(position.address)?.prime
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
              ? t("looper.stall.expired")
              : t(`looper.stall.${stallKey(position.stalled)}`)

        const isBusy = status !== "active" && status !== "paused"
        const canDeposit = position.ladder === Ladder.None
        // Aave reports uint256.max when there is no debt
        const hf =
          position.healthFactor >= 2n ** 255n
            ? HF_UNBOUNDED
            : formatUnits(position.healthFactor, WAD_DECIMALS)

        const statusChip =
          progress !== null ? (
            <LooperProgress
              key={status}
              label={t(`looper.status.${status}`)}
              progress={progress}
              leverage={getShownLeverage(pair, current)}
            />
          ) : (
            <Chip variant={statusVariant[status]} rounded size="small">
              {t(`looper.status.${status}`)}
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
                              {t(`looper.group.${group.name}`)}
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
                  columns={1}
                  breakpoint={POSITION_ROW_BREAKPOINT}
                  rowColumns={POSITION_ROW_COLUMNS}
                  stats={
                    <SStats>
                      <ValueStats
                        wrap
                        size="small"
                        font="secondary"
                        label={t("looper.positions.pnl")}
                        isLoading={hasDepositPrice && costBases[i]?.isPending}
                        customValue={
                          <Flex align="center" gap="xs">
                            <SPnlToggle
                              type="button"
                              title={
                                pnlUnit === "usd"
                                  ? t("looper.positions.pnlShowPercent")
                                  : t("looper.positions.pnlShowUsd")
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
                                variant="muted"
                                outline
                                size="micro"
                                icon={ChartLine}
                                aria-label={t("looper.pnlHistory.show")}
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
                        t("looper.open.netApy"),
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
                                {t("looper.action.resume")}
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
                                          {t("looper.tradeLimit.title")}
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
                      t("looper.details.collateral"),
                      cur(size, collateral.symbol),
                      t("common:currency", {
                        value: size * collateralPriceUsd,
                      }),
                    )}
                    {stat(
                      t("looper.details.debt"),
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
                      t("looper.positions.leverage"),
                      t("cards.looper.leverage", {
                        value: getShownLeverage(pair, current),
                      }),
                      t("looper.positions.target", {
                        value: t("cards.looper.leverage", {
                          value: getShownLeverage(pair, target),
                        }),
                      }),
                    )}
                    {stat(
                      t("looper.positions.netValue"),
                      cur(nav, collateral.symbol),
                      t("common:currency", { value: nav * collateralPriceUsd }),
                    )}
                    {stat(
                      t("looper.positions.deposited"),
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
                      t("looper.open.feeBudget"),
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
                        t("looper.rewards.prime.title", {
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
        <LooperPositionDepositModal
          pair={pair}
          position={modal.position}
          title={t("looper.deposit.title", { pair: pairLabel })}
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
        <LooperAmountModal
          title={t("looper.withdraw.title", { pair: pairLabel })}
          cta={t("common:withdraw")}
          maxCta={t("looper.withdraw.maxCta")}
          note={t("looper.withdraw.note", { symbol: collateral.symbol })}
          maxNote={t("looper.withdraw.maxNote", { debt: debt.symbol })}
          summary={(value, isMax) => (
            <LooperWithdrawSummary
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
          maxLabel={t("looper.positions.netValue")}
          priceUsd={collateralPriceUsd}
          isPending={isExiting}
          onSubmit={(value, isMax) => {
            // max is the net value as last read; once interest accrues, a withdraw of it
            // could leave dust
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
        <LooperTradeLimitModal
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
        <LooperPnlHistoryModal
          title={pairLabel}
          pair={pair}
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
        <LooperCloseModal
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
