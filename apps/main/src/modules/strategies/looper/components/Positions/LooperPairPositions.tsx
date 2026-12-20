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
  ValueStats,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { ArrowUpFromLine, ChartLine, ChevronDown, X } from "lucide-react"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { formatUnits } from "viem"

import { AssetLogo } from "@/components/AssetLogo"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import {
  type LooperPositionAction,
  LooperPositionModals,
} from "@/modules/strategies/looper/components/ManagePosition/LooperPositionModals"
import { LooperTradeLimitModal } from "@/modules/strategies/looper/components/ManagePosition/LooperTradeLimitModal"
import {
  POSITION_ROW_BREAKPOINT,
  POSITION_ROW_COLUMNS,
  SDetails,
  SPnlToggle,
  SPositionHeader,
  SPositionValue,
  SStats,
} from "@/modules/strategies/looper/components/Positions/LooperPairPositions.styled"
import { SChevron } from "@/modules/strategies/looper/components/Positions/LooperPositionsCard.styled"
import { LooperProgress } from "@/modules/strategies/looper/components/Positions/LooperProgress"
import { LooperHealthFactor } from "@/modules/strategies/looper/components/Shared/LooperHealthFactor"
import { LooperStatusChip } from "@/modules/strategies/looper/components/Shared/LooperStatusChip"
import { SMenuLabelText } from "@/modules/strategies/looper/components/Shared/MenuLabelText.styled"
import { NetApyValue } from "@/modules/strategies/looper/components/Shared/NetApyValue"
import { WAD_DECIMALS } from "@/modules/strategies/looper/config/constants"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { useLooperPositionWrites } from "@/modules/strategies/looper/hooks/useLooperPositionWrites"
import {
  type PositionPrime,
  useLooperRewards,
} from "@/modules/strategies/looper/hooks/useLooperRewards"
import { type PnlUnit } from "@/modules/strategies/looper/utils/pnl"
import { pnlColor, toShownPnl } from "@/modules/strategies/looper/utils/pnl"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"
import {
  getLooperProgress,
  holdPeakProgress,
} from "@/modules/strategies/looper/utils/status"
import { getShownLeverage } from "@/modules/strategies/looper/utils/trade"
import { scaleHuman } from "@/utils/formatting"

type ModalKind = LooperPositionAction | "tradeLimit"

type LooperPairPositionsProps = {
  rows: [LooperPositionRow, ...LooperPositionRow[]]
  pnlUnit: PnlUnit
  onPnlUnitToggle: () => void
}

export const LooperPairPositions: React.FC<LooperPairPositionsProps> = ({
  rows,
  pnlUnit,
  onPnlUnitToggle,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const writes = useLooperPositionWrites()
  const display = useResolveAssetDisplay()
  const { byAddress, prime } = useLooperRewards()
  const [openIds, setOpenIds] = useState<Set<bigint>>(new Set())
  const [modal, setModal] = useState<{
    kind: ModalKind
    position: LooperPosition
  } | null>(null)

  const [{ pair, side, kind, collateral, debt }] = rows
  const feeAsset = display(pair.feeAssetId)
  const isShort = side === "short"
  const isDirectional = kind === "directional"
  const isExiting = writes.withdraw.isPending || writes.close.isPending
  const modalRow = rows.find(
    ({ position }) => position.id === modal?.position.id,
  )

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
      {rows.map((row) => {
        const {
          position,
          status,
          pnl,
          netApy,
          supplyApy,
          borrowApy,
          nav,
          size,
          shownSize,
          collateralPriceUsd,
          debtPriceUsd,
        } = row
        const current = row.leverage
        const target = Number(
          formatUnits(position.targetLeverage, WAD_DECIMALS),
        )
        const rawProgress = getLooperProgress(status, current, target)
        const progress = holdPeakProgress(
          position.address,
          position.ladder,
          rawProgress,
        )
        const debtAmount = row.debtAmount ?? 0
        const principal = Number(
          formatUnits(position.principal, collateral.decimals),
        )
        const positionPrime = byAddress.get(position.address)?.prime
        const isBusy = status !== "active" && status !== "paused"

        const statusChip =
          progress !== null ? (
            <LooperProgress
              key={status}
              label={t(`looper.status.${status}`)}
              progress={progress}
              leverage={row.shownLeverage}
            />
          ) : (
            <LooperStatusChip status={status} position={position} />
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
                            {cur(shownSize.amount ?? 0, shownSize.symbol)}
                          </Text>
                          {side && (
                            <Chip
                              variant={isShort ? "red" : "green"}
                              rounded
                              size="extra-small"
                            >
                              {t(`looper.group.${side}`)}
                            </Chip>
                          )}
                          <Text fs="p6" lh={1} color={getToken("text.low")}>
                            {t("common:currency", {
                              value: shownSize.usd ?? 0,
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
                        isLoading={row.isPnlLoading}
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
                                  {t(
                                    "common:currency",
                                    toShownPnl(pnl.usd ?? 0),
                                  )}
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
                          supplyApy !== null &&
                          borrowApy !== null ? (
                          <NetApyValue
                            leverage={current}
                            collateral={collateral}
                            debt={debt}
                            supplyApy={supplyApy}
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
                            {row.canDeposit && (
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
                            {row.canExit && (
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
                      <LooperHealthFactor value={row.healthFactor} />,
                    )}
                    {stat(
                      t("looper.positions.leverage"),
                      t("cards.looper.leverage", {
                        value: row.shownLeverage,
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

      {modal && modalRow && modal.kind !== "tradeLimit" && (
        <LooperPositionModals
          action={modal.kind}
          positionAtOpen={modal.position}
          row={modalRow}
          writes={writes}
          pnlUnit={pnlUnit}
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
    </>
  )
}
