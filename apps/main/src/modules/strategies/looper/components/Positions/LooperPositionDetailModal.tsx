import { Ellipsis } from "@galacticcouncil/ui/assets/icons"
import {
  Box,
  Button,
  Flex,
  LoadingButton,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  Separator,
  Stack,
  Text,
  ValueStats,
  ValueStatsBottomValue,
  ValueStatsLabel,
  ValueStatsValue,
} from "@galacticcouncil/ui/components"
import { getToken, pxToRem } from "@galacticcouncil/ui/utils"
import { Plus } from "lucide-react"
import { useCallback, useState } from "react"
import { useTranslation } from "react-i18next"
import { formatUnits } from "viem"

import { AssetLogo } from "@/components/AssetLogo"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { getPortfolioLooperActions } from "@/modules/portfolio/looper/PortfolioLooperActions.utils"
import { PortfolioLooperActionsMenu } from "@/modules/portfolio/looper/PortfolioLooperActionsMenu"
import {
  type LooperPositionAction,
  LooperPositionModals,
} from "@/modules/strategies/looper/components/ManagePosition/LooperPositionModals"
import { SDetails } from "@/modules/strategies/looper/components/Positions/LooperPairPositions.styled"
import { LooperPnlHistory } from "@/modules/strategies/looper/components/Positions/LooperPnlHistory"
import { BreakdownValue } from "@/modules/strategies/looper/components/Shared/BreakdownValue"
import { LooperHealthFactor } from "@/modules/strategies/looper/components/Shared/LooperHealthFactor"
import { LooperLeverageChip } from "@/modules/strategies/looper/components/Shared/LooperLeverageChip"
import { LooperPnlBreakdown } from "@/modules/strategies/looper/components/Shared/LooperPnlBreakdown"
import { LooperPositionStatus } from "@/modules/strategies/looper/components/Shared/LooperPositionStatus"
import { LooperRealizedPnlBreakdown } from "@/modules/strategies/looper/components/Shared/LooperRealizedPnlBreakdown"
import { NetApyValue } from "@/modules/strategies/looper/components/Shared/NetApyValue"
import { WAD_DECIMALS } from "@/modules/strategies/looper/config/constants"
import {
  useFormatPnl,
  useFormatRowPnl,
} from "@/modules/strategies/looper/hooks/useFormatPnl"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { type LooperPositionWrites } from "@/modules/strategies/looper/hooks/useLooperPositionWrites"
import {
  type PositionPrime,
  useLooperRewards,
} from "@/modules/strategies/looper/hooks/useLooperRewards"
import { usePositionEntryPrice } from "@/modules/strategies/looper/hooks/usePositionPnlHistory"
import {
  pnlAmountColor,
  pnlColor,
  type PnlUnit,
  toShownPnlAmount,
} from "@/modules/strategies/looper/utils/pnl"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"
import {
  getLiquidationPrice,
  getShownLeverage,
} from "@/modules/strategies/looper/utils/trade"
import { scaleHuman } from "@/utils/formatting"

type LooperPositionDetailModalProps = {
  row: LooperPositionRow
  writes: LooperPositionWrites
  pnlUnit: PnlUnit
  onClose: () => void
}

export const LooperPositionDetailModal: React.FC<
  LooperPositionDetailModalProps
> = ({ row, writes, pnlUnit, onClose }) => {
  const { t } = useTranslation(["strategies", "common"])
  const display = useResolveAssetDisplay()
  const { byAddress, prime } = useLooperRewards()
  const formatPnl = useFormatPnl()
  const formatRowPnl = useFormatRowPnl()
  // actions open on top of this modal, which stays for when they close
  const [action, setAction] = useState<{
    kind: LooperPositionAction
    position: LooperPosition
  } | null>(null)

  // the chart measures itself once, so wait until the modal has scaled in
  const [isModalOpen, setIsModalOpen] = useState(false)
  const modalRef = useCallback((modal: HTMLDivElement | null) => {
    if (!modal) return
    Promise.allSettled(
      modal.getAnimations().map(({ finished }) => finished),
    ).then(() => setIsModalOpen(true))
  }, [])

  const {
    position,
    pair,
    side,
    status,
    pnl,
    collateral,
    debt,
    collateralPriceUsd,
    debtPriceUsd,
    nav,
    size,
    realized,
  } = row
  const feeAsset = display(pair.feeAssetId)
  const debtAmount = row.debtAmount ?? 0
  const target = Number(formatUnits(position.targetLeverage, WAD_DECIMALS))
  const entryPrice = usePositionEntryPrice(position, side)
  const tradedPriceUsd = side === "short" ? debtPriceUsd : collateralPriceUsd
  const isLiquidatable =
    tradedPriceUsd > 0 && row.healthFactor > 0 && isFinite(row.healthFactor)
  const isPaused = status === "paused"
  const isBusy = status !== "active" && !isPaused
  const isExiting = writes.withdraw.isPending || writes.close.isPending
  const openAction = (kind: LooperPositionAction) =>
    setAction({ kind, position })
  // Add is the main action, unless a paused position needs resuming first
  const menuActions = getPortfolioLooperActions({
    canDeposit: isPaused && row.canDeposit,
    canExit: row.canExit,
  })

  const cur = (value: number, symbol: string) =>
    t("common:currency", { value, symbol })
  const usd = (value: number) => t("common:currency", { value })

  const stat = (
    label: React.ReactNode,
    value: React.ReactNode,
    {
      bottom,
      logoId,
      isLoading,
    }: { bottom?: string; logoId?: string; isLoading?: boolean } = {},
  ) => {
    const text = (
      <Text fs="p3" fw={500} lh={1}>
        {value}
      </Text>
    )
    return (
      <ValueStats
        wrap
        size="small"
        font="secondary"
        isLoading={isLoading}
        customLabel={<ValueStatsLabel>{label}</ValueStatsLabel>}
        customValue={
          logoId ? (
            <Flex align="center" gap="s">
              <AssetLogo id={logoId} size="small" />
              <Stack gap="xs">
                {text}
                {bottom && (
                  <ValueStatsBottomValue>{bottom}</ValueStatsBottomValue>
                )}
              </Stack>
            </Flex>
          ) : (
            text
          )
        }
        bottomLabel={logoId ? undefined : bottom}
      />
    )
  }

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
  const positionPrime = byAddress.get(position.address)?.prime
  const primeStat =
    prime && positionPrime ? getPrimeStat(positionPrime, prime) : undefined

  const otherUnit = pnlUnit === "usd" ? "percent" : "usd"
  const pnlIn = (unit: PnlUnit) =>
    pnl &&
    (unit === "usd"
      ? formatRowPnl(pnl)
      : formatPnl(pnl.percent, "percent", pnl.isApprox))

  return (
    <>
      <Modal ref={modalRef} open onOpenChange={onClose} centered>
        <ModalHeader
          title={`${collateral.symbol}/${debt.symbol}`}
          customTitle={
            <Flex align="center" gap="base" wrap pr={pxToRem(40)}>
              <AssetLogo
                id={[collateral.logoId, debt.logoId]}
                size="medium"
                collapsed
              />
              <Text
                fs="h7"
                fw={500}
                font="primary"
                color={getToken("text.high")}
              >
                {collateral.symbol}/{debt.symbol}
              </Text>
              <LooperLeverageChip row={row} />
              {status !== "active" && <LooperPositionStatus row={row} />}
            </Flex>
          }
        />
        <ModalBody noPadding>
          <Box p="var(--modal-content-padding)">
            {row.kind === "directional" ? (
              <LooperPnlHistory
                row={row}
                unit={pnlUnit}
                isReady={isModalOpen}
              />
            ) : (
              <Flex gap="xl" wrap>
                <ValueStats
                  wrap
                  size="medium"
                  label={t("looper.positions.pnl")}
                  isLoading={row.isPnlLoading}
                  customValue={
                    <ValueStatsValue
                      size="medium"
                      sx={{
                        color:
                          pnl &&
                          (pnlUnit === "usd"
                            ? pnlAmountColor(pnl)
                            : pnlColor(pnl.percent)),
                      }}
                    >
                      <BreakdownValue
                        font="primary"
                        breakdown={
                          pnl && <LooperPnlBreakdown row={row} pnl={pnl} />
                        }
                      >
                        {pnlIn(pnlUnit) ?? t("common:notAvailable")}
                      </BreakdownValue>
                    </ValueStatsValue>
                  }
                  customBottomLabel={
                    pnl && (
                      <ValueStatsBottomValue>
                        {pnlIn(otherUnit)}
                      </ValueStatsBottomValue>
                    )
                  }
                />
                <ValueStats
                  wrap
                  size="medium"
                  label={t("looper.positions.netValue")}
                  value={usd(nav * collateralPriceUsd)}
                  bottomLabel={cur(nav, collateral.symbol)}
                />
              </Flex>
            )}
          </Box>
          <Separator />
          <SDetails>
            <div>
              {stat(
                t("looper.details.collateral"),
                cur(size, collateral.symbol),
                {
                  bottom: usd(size * collateralPriceUsd),
                  logoId: collateral.logoId,
                },
              )}
              {stat(t("looper.details.debt"), cur(debtAmount, debt.symbol), {
                bottom: usd(debtAmount * debtPriceUsd),
                logoId: debt.logoId,
              })}
              {side &&
                stat(
                  t("looper.trade.entryPrice"),
                  entryPrice.data
                    ? usd(entryPrice.data)
                    : t("common:notAvailable"),
                  { isLoading: entryPrice.isLoading },
                )}
              {side &&
                stat(
                  t("looper.trade.liquidationPrice"),
                  isLiquidatable
                    ? usd(
                        getLiquidationPrice(
                          side,
                          tradedPriceUsd,
                          row.healthFactor,
                        ),
                      )
                    : t("common:notAvailable"),
                )}
              {stat(
                t("common:healthFactor"),
                <LooperHealthFactor value={row.healthFactor} />,
              )}
              {stat(
                t("looper.positions.leverage"),
                t("cards.looper.leverage", { value: row.shownLeverage }),
                {
                  bottom: t("looper.positions.target", {
                    value: t("cards.looper.leverage", {
                      value: getShownLeverage(pair, target),
                    }),
                  }),
                },
              )}
              {stat(
                t("looper.open.netApy"),
                row.netApy !== null &&
                  row.supplyApy !== null &&
                  row.borrowApy !== null ? (
                  <NetApyValue
                    leverage={row.leverage}
                    collateral={collateral}
                    debt={debt}
                    supplyApy={row.supplyApy}
                    borrowApy={row.borrowApy}
                    netApy={row.netApy}
                  />
                ) : (
                  t("common:notAvailable")
                ),
              )}
              {stat(
                t("looper.positions.deposited"),
                cur(
                  Number(formatUnits(position.principal, collateral.decimals)),
                  collateral.symbol,
                ),
                { logoId: collateral.logoId },
              )}
              {stat(
                t("common:tradeLimit"),
                <Flex as="span" align="center" gap="s">
                  {t("common:percent", { value: position.slippageBps / 100 })}
                  <Button
                    size="micro"
                    uppercase
                    outline
                    variant="accent"
                    onClick={() => openAction("tradeLimit")}
                  >
                    {t("common:edit")}
                  </Button>
                </Flex>,
              )}
              {stat(
                t("looper.open.feeBudget"),
                cur(
                  Number(formatUnits(position.feeBudget, feeAsset.decimals)),
                  feeAsset.symbol,
                ),
                { logoId: feeAsset.logoId },
              )}
              {!(realized && toShownPnlAmount(realized.pnl).value === 0) && (
                <ValueStats
                  wrap
                  size="small"
                  font="secondary"
                  label={t("looper.positions.realizedPnl")}
                  isLoading={row.isRealizedPnlLoading}
                  customValue={
                    <Text
                      fs="p3"
                      fw={500}
                      lh={1}
                      color={
                        realized ? pnlAmountColor(realized.pnl) : undefined
                      }
                    >
                      <BreakdownValue
                        breakdown={
                          realized && (
                            <LooperRealizedPnlBreakdown realized={realized} />
                          )
                        }
                      >
                        {(realized && formatRowPnl(realized.pnl)) ??
                          t("common:notAvailable")}
                      </BreakdownValue>
                    </Text>
                  }
                />
              )}
              {prime &&
                primeStat &&
                stat(
                  t("looper.rewards.prime.title", { symbol: prime.symbol }),
                  primeStat.value,
                  { bottom: primeStat.bottom },
                )}
            </div>
          </SDetails>
        </ModalBody>
        {!isBusy && (
          <ModalFooter>
            <Flex gap="base" justify="flex-end" sx={{ flex: 1 }}>
              {isPaused ? (
                <LoadingButton
                  size="large"
                  sx={{ flex: 1 }}
                  isLoading={writes.resume.isPending}
                  onClick={() => writes.resume.mutate(position)}
                >
                  {t("looper.action.resume")}
                </LoadingButton>
              ) : (
                row.canDeposit && (
                  <Button
                    variant="secondary"
                    size="large"
                    sx={{ flex: 1 }}
                    iconStart={Plus}
                    onClick={() => openAction("deposit")}
                  >
                    {t("common:add")}
                  </Button>
                )
              )}
              {menuActions.length > 0 && (
                <PortfolioLooperActionsMenu
                  row={row}
                  actions={menuActions}
                  onAction={({ action }) => openAction(action)}
                  size="medium"
                >
                  <Button
                    variant="tertiary"
                    outline
                    size="large"
                    icon={Ellipsis}
                    aria-label={t("common:actions")}
                    disabled={isExiting}
                  />
                </PortfolioLooperActionsMenu>
              )}
            </Flex>
          </ModalFooter>
        )}
      </Modal>
      {action && (
        <LooperPositionModals
          action={action.kind}
          positionAtOpen={action.position}
          row={row}
          writes={writes}
          onClose={() => setAction(null)}
        />
      )}
    </>
  )
}
