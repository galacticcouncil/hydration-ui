import { type ReserveSummary } from "@galacticcouncil/money-market/types"
import {
  Alert,
  AssetButton,
  AssetInput,
  Box,
  Button,
  CollapsibleContent,
  CollapsibleRoot,
  Flex,
  FormLabel,
  LoadingButton,
  Modal,
  ModalBody,
  ModalHeader,
  Separator,
  Skeleton,
  Slider,
  Stack,
  Summary,
  SummaryRow,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken, pxToRem } from "@galacticcouncil/ui/utils"
import { useAccount } from "@galacticcouncil/web3-connect"
import { useQuery } from "@tanstack/react-query"
import Big from "big.js"
import { useEffect, useMemo, useState } from "react"
import { Controller, FormProvider } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { useMountedState } from "react-use"
import { formatUnits } from "viem"

import { useAccountBalances } from "@/api/balances/account.hooks"
import { bestSellQuery } from "@/api/trade"
import { AssetLogo } from "@/components/AssetLogo"
import { AuthorizedAction } from "@/components/AuthorizedAction/AuthorizedAction"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { TradeLimitEditor } from "@/modules/liquidity/components/TradeLimitRow/TradeLimitEditor"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { CollateralPickerModal } from "@/modules/strategies/looper/components/LoopPicker/CollateralPickerModal"
import { DebtPickerModal } from "@/modules/strategies/looper/components/LoopPicker/DebtPickerModal"
import { LoopSwapStrip } from "@/modules/strategies/looper/components/LoopSwap/LoopSwapStrip"
import { useLooperOpenForm } from "@/modules/strategies/looper/components/OpenPosition/LooperOpenForm.form"
import { LooperPositionPreview } from "@/modules/strategies/looper/components/OpenPosition/LooperPositionPreview"
import { TradePositionPreview } from "@/modules/strategies/looper/components/OpenPosition/TradePositionPreview"
import { LooperSwapResult } from "@/modules/strategies/looper/components/Shared/LooperSwapResult"
import { LOOPER_LEVERAGE_STEP } from "@/modules/strategies/looper/config/constants"
import {
  findLoopGroup,
  isOfferedInGroup,
  isYieldLoopEnabled,
  LOOPER_PAIRS,
  type LooperPair,
  type TradeSide,
} from "@/modules/strategies/looper/config/pairs"
import { useFactoryMaxLeverage } from "@/modules/strategies/looper/hooks/useLooperFactory"
import { type LooperPairMetrics } from "@/modules/strategies/looper/hooks/useLooperPairMetrics"
import { useLoopFillCheck } from "@/modules/strategies/looper/hooks/useLoopFills"
import {
  getDebtOptions,
  useLoopOptions,
} from "@/modules/strategies/looper/hooks/useLoopOptions"
import { useLoopSwap } from "@/modules/strategies/looper/hooks/useLoopSwap"
import {
  DryRunRefusedError,
  useOpenLooperPosition,
} from "@/modules/strategies/looper/hooks/useOpenLooperPosition"
import { type PairRisk } from "@/modules/strategies/looper/hooks/usePairRiskLevels"
import { usePayMaxBalance } from "@/modules/strategies/looper/hooks/usePayAsset"
import { pickAlerts } from "@/modules/strategies/looper/utils/alerts"
import { type FillBlock } from "@/modules/strategies/looper/utils/fills"
import {
  getDefaultDebt,
  summarizeCollaterals,
} from "@/modules/strategies/looper/utils/loops"
import { getLeverageMarks } from "@/modules/strategies/looper/utils/marks"
import {
  getCapRoom,
  getEntryCost,
  getMaxDeposit,
  projectLooperPosition,
} from "@/modules/strategies/looper/utils/projection"
import {
  getMinLeverage,
  getShortDeposit,
  getShortSize,
  getShownLeverage,
  getTradeGroup,
} from "@/modules/strategies/looper/utils/trade"
import {
  InlineSwap,
  type InlineSwapResult,
} from "@/modules/trade/swap/components/InlineSwap/InlineSwap"
import { useAssets } from "@/providers/assetsProvider"
import { useRpcProvider } from "@/providers/rpcProvider"
import {
  LOOPER_SLIPPAGE_OPTIONS,
  looperSlippageSchema,
  useLooperSettings,
} from "@/states/looperSettings"
import { percentageOf } from "@/utils/formatting"

type LooperOpenFormProps = {
  pair: LooperPair
  metrics?: LooperPairMetrics | null
  riskAt?: (hf: number) => PairRisk | null
  collateralReserve?: ReserveSummary | null
  debtReserve?: ReserveSummary | null
  onPairChange: (collateralAssetId: string, debtAssetId: string) => void
  onSuccess?: () => void
  side?: TradeSide
  restrictToGroup?: boolean
  swapStep?: boolean
  onSwapStepChange?: (open: boolean) => void
  onSwapPendingChange?: (isPending: boolean) => void
}

const SHORT_SIZE_DECIMALS = 8

const CTA_VARIANT = { long: "success", short: "danger" } as const

export const LooperOpenForm: React.FC<LooperOpenFormProps> = ({
  pair,
  metrics,
  riskAt,
  collateralReserve,
  debtReserve,
  onPairChange,
  onSuccess,
  side,
  restrictToGroup = false,
  swapStep,
  onSwapStepChange,
  onSwapPendingChange,
}) => {
  const isLoading = !metrics || !collateralReserve || !debtReserve
  const collateralPriceUsd = Number(collateralReserve?.priceInUsd ?? 0)
  const debtPriceUsd = Number(debtReserve?.priceInUsd ?? 0)
  const { t } = useTranslation(["looper", "strategies", "common"])
  const { getAssetWithFallback } = useAssets()
  const display = useResolveAssetDisplay()
  const { account } = useAccount()
  const { isBalanceLoading } = useAccountBalances()
  const rpc = useRpcProvider()
  const {
    data: factoryMaxLeverage,
    isPending: isFactoryMaxPending,
    isPlaceholderData: isFactoryMaxStale,
  } = useFactoryMaxLeverage(pair)
  const isSliderLoading = isLoading || isFactoryMaxPending
  const openMutation = useOpenLooperPosition(pair)
  const isPending = openMutation.isPending
  const isMounted = useMountedState()
  const { slippage, setSlippage } = useLooperSettings()
  const group = side
    ? getTradeGroup(side)
    : restrictToGroup
      ? findLoopGroup(pair.collateralAssetId, pair.debtAssetId)
      : undefined
  const { options: marketOptions } = useLoopOptions()
  const options = useMemo(
    () =>
      marketOptions?.filter(({ pair: { collateralAssetId, debtAssetId } }) =>
        group
          ? isOfferedInGroup(group, collateralAssetId, debtAssetId)
          : isYieldLoopEnabled(collateralAssetId, debtAssetId),
      ),
    [group, marketOptions],
  )
  const collaterals = useMemo(
    () =>
      options &&
      summarizeCollaterals(
        side === "short"
          ? options.filter((o) => o.pair.debtAssetId === pair.debtAssetId)
          : options,
      ),
    [options, side, pair.debtAssetId],
  )
  const canPickCollateral = !!collaterals && collaterals.length > 1
  const pickCollateral = () => setPicker("collateral")
  const debtOptions = useMemo(
    () => getDebtOptions(options ?? [], pair.collateralAssetId),
    [options, pair.collateralAssetId],
  )
  const [picker, setPicker] = useState<"collateral" | "debt" | null>(null)

  const collateral = display(pair.collateralAssetId)
  const debt = display(pair.debtAssetId)
  const aCollateral = getAssetWithFallback(pair.aCollateralAssetId.toString())
  const feeAsset = display(pair.feeAssetId)

  const payLimits = usePayMaxBalance(pair, { buysBudget: true })
  const {
    maxBalance: balance,
    requiredBudget,
    budgetSwap,
    missingForFee,
    isBudgetUnavailable,
    isResolved: isBalanceResolved,
    isError: isFeeError,
  } = payLimits
  const canSwap = !isBalanceLoading && Big(balance).eq(0)
  const { swapProps, clampReceived } = useLoopSwap(pair, payLimits)
  const [isSwapModalOpen, setIsSwapModalOpen] = useState(false)
  const setSwapOpen = onSwapStepChange ?? setIsSwapModalOpen
  const hasFeeBudget = !missingForFee && !isBudgetUnavailable

  const minLeverage = getMinLeverage(pair)
  const metricsMaxLeverage = metrics?.maxLeverage ?? minLeverage
  const maxLeverage = factoryMaxLeverage
    ? Math.min(metricsMaxLeverage, factoryMaxLeverage)
    : metricsMaxLeverage

  const form = useLooperOpenForm({
    maxBalance: balance,
    defaultLeverage: minLeverage,
  })
  const { control, handleSubmit, watch, formState, getValues, setValue } = form
  const [amount, leverage] = watch(["amount", "leverage"])

  useEffect(() => {
    if (getValues("amount")) form.trigger("amount")
  }, [balance, getValues, form])

  useEffect(() => {
    if (!metrics || isFactoryMaxStale) return
    const current = getValues("leverage")
    const clamped = Math.min(Math.max(current, minLeverage), maxLeverage)
    if (clamped !== current) setValue("leverage", clamped)
  }, [
    metrics,
    minLeverage,
    maxLeverage,
    isFactoryMaxStale,
    getValues,
    setValue,
  ])

  const [typedSize, setTypedSize] = useState<string | null>(null)
  const shortPrices = {
    leverage,
    assetPriceUsd: debtPriceUsd,
    againstPriceUsd: collateralPriceUsd,
  }
  const shortSize =
    typedSize ??
    getShortSize(
      amount,
      shortPrices,
      Math.min(debt.decimals, SHORT_SIZE_DECIMALS),
    )
  const sizedDeposit =
    typedSize === null
      ? null
      : getShortDeposit(typedSize, shortPrices, collateral.decimals)
  useEffect(() => {
    if (sizedDeposit !== null)
      setValue("amount", sizedDeposit, { shouldValidate: true })
  }, [sizedDeposit, setValue])

  const collateralAmount = Number(amount || 0)

  const attempt = `${pair.slug}:${amount}:${leverage}:${slippage}`
  const [refusedAttempt, setRefusedAttempt] = useState<string | null>(null)

  const projection = projectLooperPosition({
    amount: collateralAmount,
    collateralPriceUsd,
    debtPriceUsd,
    leverage,
    lt: metrics?.lt ?? 0,
    minHf: metrics?.minHf ?? 0,
    supplyApy: metrics?.supplyApy ?? 0,
    borrowApy: metrics?.borrowApy ?? 0,
  })

  const [debouncedDebt] = useDebouncedValue(
    projection.debt > 0 ? projection.debt.toFixed(debt.decimals) : "",
  )
  const { data: entryQuote, isLoading: isEntryQuoteLoading } = useQuery(
    bestSellQuery(rpc, {
      assetIn: pair.debtAssetId,
      // the intent asks for the aToken, so price the entry against it
      assetOut: pair.aCollateralAssetId.toString(),
      amountIn: debouncedDebt,
    }),
  )
  const entryCost = entryQuote
    ? getEntryCost({
        amount: collateralAmount,
        debt: Number(debouncedDebt),
        quotedOut: Number(
          formatUnits(entryQuote.amountOut, aCollateral.decimals),
        ),
        collateralPriceInDebt: collateralPriceUsd / debtPriceUsd,
      })
    : null

  const leverageLabel = (value: number) =>
    t("strategies:cards.looper.leverage", {
      value: getShownLeverage(pair, value),
    })
  const feeBudget = formatUnits(pair.feeBudget, feeAsset.decimals)

  const fillBlock = useLoopFillCheck(pair, projection.debtUsd, {
    collateralPriceUsd,
    debtPriceUsd,
  })

  const debtRooms = isLoading
    ? []
    : [
        getCapRoom(debtReserve.borrowCap, debtReserve.totalDebt),
        Number(metrics.availableLiquidity),
      ].filter((r) => r !== null)
  const getMaxDepositAt = (leverage: number) =>
    isLoading
      ? null
      : getMaxDeposit({
          leverage,
          collateralPriceUsd,
          debtPriceUsd,
          supplyRoom: getCapRoom(
            collateralReserve.supplyCap,
            collateralReserve.totalLiquidity,
          ),
          debtRoom: debtRooms.length ? Math.min(...debtRooms) : null,
          ceilingRoomUsd: collateralReserve.isIsolated
            ? Number(collateralReserve.availableDebtCeilingUsd)
            : null,
        })
  const maxDeposit = getMaxDepositAt(leverage)
  const overMax = maxDeposit !== null && collateralAmount > maxDeposit

  const canSubmit =
    !isLoading &&
    !isFactoryMaxPending &&
    !isFactoryMaxStale &&
    leverage >= minLeverage &&
    leverage <= maxLeverage &&
    (sizedDeposit === null || sizedDeposit === amount) &&
    formState.isValid &&
    hasFeeBudget &&
    !metrics?.unavailableReason &&
    fillBlock === null &&
    !overMax &&
    isBalanceResolved &&
    Big(amount || "0").lte(balance) &&
    !isPending

  const getFillAlert = ({ cause, neededLimit }: FillBlock) =>
    neededLimit === null
      ? {
          title: t("open.noLiquidity.title"),
          description: t("open.noLiquidity.description"),
        }
      : {
          title: t("open.limitTooLow.title"),
          description: t(`open.limitTooLow.${cause}`, {
            needed: neededLimit,
            limit: slippage,
          }),
          action: (
            <Button
              type="button"
              size="small"
              variant="secondary"
              disabled={isPending}
              onClick={() => setSlippage(neededLimit)}
            >
              {t("open.limitTooLow.action", { needed: neededLimit })}
            </Button>
          ),
        }

  const alerts = pickAlerts([
    metrics?.unavailableReason && {
      blocks: true,
      variant: "error",
      description: t(`unavailable.${metrics.unavailableReason}`, {
        collateral: collateral.symbol,
        debt: debt.symbol,
      }),
    },
    account &&
      !isLoading &&
      !isBalanceLoading &&
      !hasFeeBudget && {
        blocks: true,
        variant: "warning",
        description: missingForFee
          ? t("open.feeBalanceLow", {
              amount: missingForFee,
              symbol: feeAsset.symbol,
            })
          : t("open.feeBudgetLow", {
              amount: requiredBudget,
              symbol: feeAsset.symbol,
            }),
      },
    isFeeError && {
      blocks: true,
      variant: "warning",
      description: t("feeUnavailable"),
    },
    overMax && {
      blocks: true,
      variant: "error",
      description:
        side === "short"
          ? t("trade.short.maxAmount", {
              amount: getShortSize(
                maxDeposit.toString(),
                shortPrices,
                SHORT_SIZE_DECIMALS,
              ),
              symbol: debt.symbol,
            })
          : t(side ? "trade.long.maxAmount" : "open.maxAmount", {
              amount: maxDeposit,
              symbol: collateral.symbol,
            }),
    },
    fillBlock && {
      blocks: true,
      variant: "error",
      ...getFillAlert(fillBlock),
    },
    refusedAttempt === attempt &&
      !isPending && {
        blocks: false,
        variant: "error",
        description: t("dryRunFailed"),
      },
  ])

  const amountNum = Number(amount || 0)
  const openLabel = side ? t(`trade.${side}.cta`) : t("open.cta")
  const ctaLabel = (() => {
    if (isLoading) return openLabel
    if (metrics?.unavailableReason)
      return side
        ? t(`trade.${side}.unavailable`)
        : t("open.ctaState.unavailable")
    if (!(amountNum > 0)) return t("open.ctaState.enterAmount")
    if (amountNum > Number(balance))
      return t("open.ctaState.insufficientBalance", {
        symbol: collateral.symbol,
      })
    // in the order of the alerts, so the button names the one that is shown
    if (!hasFeeBudget)
      return t("open.ctaState.feeBudget", { symbol: feeAsset.symbol })
    if (overMax) return t("open.ctaState.tooLarge")
    if (fillBlock)
      return fillBlock.neededLimit === null
        ? t("open.noLiquidity.cta")
        : t("open.limitTooLow.cta")
    return openLabel
  })()

  const onSwapped = ({ amountOut }: InlineSwapResult) => {
    setTypedSize(null)
    setValue("amount", clampReceived(amountOut), { shouldValidate: true })
    setSwapOpen(false)
  }
  const loopSwap = swapProps && (
    <InlineSwap
      {...swapProps}
      onSuccess={onSwapped}
      onPendingChange={onSwapPendingChange}
    />
  )

  const onSubmit = handleSubmit(({ amount, leverage }) => {
    if (!canSubmit) return
    openMutation.mutate(
      {
        amount,
        leverage,
        collateralPriceInDebt: collateralPriceUsd / debtPriceUsd,
        budgetSwap: budgetSwap?.maxAmountIn
          ? {
              amountOut: budgetSwap.amountOut,
              maxAmountIn: Big(budgetSwap.maxAmountIn)
                .plus(balance)
                .minus(amount)
                .toFixed(),
            }
          : undefined,
        onSubmitted: () => {
          if (!isMounted()) return
          setTypedSize(null)
          form.resetField("amount")
          onSuccess?.()
        },
      },
      {
        onError: (error) => {
          if (error instanceof DryRunRefusedError) setRefusedAttempt(attempt)
        },
      },
    )
  })

  if (swapStep) return loopSwap

  const preview = {
    leverage,
    collateral,
    debt,
    supplyApy: metrics?.supplyApy ?? 0,
    borrowApy: metrics?.borrowApy ?? 0,
    risk: riskAt?.(projection.healthFactor) ?? null,
    projection,
    isLoading,
  }
  const debtAsset = {
    symbol: debt.symbol,
    icon: <AssetLogo id={debt.logoId} />,
  }
  const depositLabel =
    side === "long"
      ? t("group.long")
      : side === "short"
        ? t("trade.collateral")
        : t("open.deposit")
  const depositInput = (
    <>
      {canSwap && (
        <Box pb="m">
          <LoopSwapStrip
            collateral={collateral}
            onSwap={() => setSwapOpen(true)}
          />
        </Box>
      )}
      <Controller
        control={control}
        name="amount"
        render={({ field, fieldState }) => {
          const onAmount = (value: string) => {
            setTypedSize(null)
            field.onChange(value)
          }
          return (
            <AssetInput
              label={depositLabel}
              asset={{
                symbol: collateral.symbol,
                icon: <AssetLogo id={collateral.logoId} />,
              }}
              onAssetClick={canPickCollateral ? pickCollateral : undefined}
              value={field.value}
              onChange={onAmount}
              isDisplayValueLoading={isLoading}
              displayValue={t("common:currency", {
                value: Number(field.value || 0) * collateralPriceUsd,
              })}
              balance={{
                label: t("common:balance"),
                value: t("common:number", { value: balance }),
                onMax: () => onAmount(balance),
                onPercentage: (percent) =>
                  onAmount(percentageOf(balance, percent, collateral.decimals)),
                isMaxDisabled: !isBalanceResolved || !(Number(balance) > 0),
                isLoading: isBalanceLoading,
              }}
              amountError={
                typedSize !== null && !field.value
                  ? undefined
                  : fieldState.error?.message
              }
            />
          )
        }}
      />
    </>
  )

  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit}>
        <Box py="primary">
          {side === "short" ? (
            <AssetInput
              label={t("group.short")}
              asset={debtAsset}
              onAssetClick={() => setPicker("debt")}
              value={shortSize}
              onChange={setTypedSize}
              isDisplayValueLoading={isLoading}
              displayValue={t("common:currency", {
                value: Number(shortSize || 0) * debtPriceUsd,
              })}
            />
          ) : (
            depositInput
          )}
        </Box>

        <Separator mx="-primary" />

        {side === "short" ? (
          <>
            <Box py="primary">{depositInput}</Box>
            <Separator mx="-primary" />
          </>
        ) : !side ? (
          <>
            <Stack gap="m" py="primary">
              <FormLabel>{t("custom.step.borrow")}</FormLabel>
              <AssetButton
                asset={debtAsset}
                onClick={
                  debtOptions.length > 1 ? () => setPicker("debt") : undefined
                }
                fullWidth
              />
            </Stack>
            <Separator mx="-primary" />
          </>
        ) : null}

        <Stack gap="s" py="l">
          <Flex justify="space-between" align="center">
            <Text fs="p3" fw={500} lh="m" color={getToken("text.high")}>
              {t("open.leverage")}
            </Text>
            <Text fs="p3" fw={500} lh="m" color={getToken("text.high")}>
              {isSliderLoading ? (
                <Skeleton width={pxToRem(32)} height="1em" />
              ) : (
                leverageLabel(leverage)
              )}
            </Text>
          </Flex>
          <Box position="relative">
            <Box visibility={isSliderLoading ? "hidden" : undefined}>
              <Controller
                control={control}
                name="leverage"
                render={({ field }) => (
                  <Slider
                    min={minLeverage}
                    max={maxLeverage}
                    step={LOOPER_LEVERAGE_STEP}
                    value={field.value}
                    onChange={field.onChange}
                    disabled={isSliderLoading}
                    marks={
                      isSliderLoading
                        ? []
                        : getLeverageMarks(
                            minLeverage,
                            maxLeverage,
                            leverageLabel,
                          )
                    }
                  />
                )}
              />
            </Box>
            {isSliderLoading && (
              <Flex
                position="absolute"
                top={0}
                left={0}
                right={0}
                height={pxToRem(24)}
                align="center"
              >
                <Box
                  width="100%"
                  height={pxToRem(4)}
                  borderRadius="full"
                  bg={getToken("details.skeleton")}
                />
              </Flex>
            )}
          </Box>
        </Stack>

        <Separator mx="-primary" />

        {side ? (
          <TradePositionPreview
            {...preview}
            side={side}
            deposit={collateralAmount}
            entryPriceUsd={side === "long" ? collateralPriceUsd : debtPriceUsd}
          />
        ) : (
          <LooperPositionPreview
            {...preview}
            eModeLabel={
              pair.eMode ? (collateralReserve?.eModeLabel ?? null) : null
            }
          />
        )}

        <Stack gap="m" pt="xl" pb="primary">
          {alerts.map((alert) => (
            <Alert key={alert.description} {...alert} />
          ))}

          <AuthorizedAction size="large" width="100%">
            <LoadingButton
              type="submit"
              size="large"
              width="100%"
              isLoading={isPending}
              variant={side && CTA_VARIANT[side]}
              disabled={!canSubmit}
              disabledVariant="muted"
            >
              {ctaLabel}
            </LoadingButton>
          </AuthorizedAction>
        </Stack>

        <CollapsibleRoot open={amountNum > 0}>
          <CollapsibleContent>
            <Separator mx="-primary" />
            <Summary
              separator={<Separator mx="-primary" />}
              withTrailingSeparator={false}
              pb="l"
              rowHeight="tight"
            >
              {!side && (
                <SummaryRow
                  label={t("open.totalCollateral")}
                  loading={isLoading}
                  content={t("common:currency", {
                    prefix: t("common:approx.short"),
                    value: projection.collateral,
                    symbol: collateral.symbol,
                  })}
                />
              )}
              {!side && (
                <SummaryRow
                  label={t("trade.borrowed")}
                  loading={isLoading}
                  content={t("common:currency", {
                    prefix: t("common:approx.short"),
                    value: projection.debt,
                    symbol: debt.symbol,
                  })}
                />
              )}
              <SummaryRow
                label={t("common:tradeLimit")}
                content={
                  <TradeLimitEditor
                    value={slippage}
                    onChange={setSlippage}
                    schema={looperSlippageSchema}
                    options={LOOPER_SLIPPAGE_OPTIONS}
                    title={t("common:tradeLimit")}
                    description={t("open.tradeLimit.description")}
                    disabled={isPending}
                  />
                }
              />
              <SummaryRow
                label={
                  entryCost && entryCost.cost < 0
                    ? t("open.entryGain")
                    : t("open.entryCost")
                }
                tooltip={t("open.entryTooltip")}
                loading={isEntryQuoteLoading}
                content={
                  entryCost ? (
                    <LooperSwapResult
                      value={-entryCost.cost}
                      base={collateralAmount}
                      symbol={collateral.symbol}
                    />
                  ) : (
                    t("common:notAvailable")
                  )
                }
              />
              <SummaryRow
                label={t("open.feeBudget")}
                tooltip={t("open.feeBudgetTooltip", {
                  symbol: feeAsset.symbol,
                })}
                content={t("common:currency", {
                  value: feeBudget,
                  symbol: feeAsset.symbol,
                })}
              />
              {budgetSwap && hasFeeBudget && (
                <SummaryRow
                  label={t("open.budgetSwap", { symbol: feeAsset.symbol })}
                  tooltip={t("open.budgetSwapTooltip", {
                    amount: budgetSwap.amountOut,
                    symbol: feeAsset.symbol,
                    collateral: collateral.symbol,
                  })}
                  loading={!budgetSwap.maxAmountIn}
                  content={t("common:currency", {
                    prefix: t("common:approx.short"),
                    value: budgetSwap.maxAmountIn,
                    symbol: collateral.symbol,
                  })}
                />
              )}
            </Summary>
          </CollapsibleContent>
        </CollapsibleRoot>
      </form>

      {isSwapModalOpen && (
        <Modal variant="popup" open onOpenChange={setIsSwapModalOpen}>
          <ModalHeader title={t("swap.title", { symbol: collateral.symbol })} />
          <ModalBody>{loopSwap}</ModalBody>
        </Modal>
      )}
      {picker === "collateral" && collaterals && (
        <CollateralPickerModal
          title={side && t("common:selectAsset")}
          collaterals={collaterals}
          selectedId={pair.collateralAssetId}
          onSelect={(collateralAssetId) => {
            const keepsDebt =
              group &&
              collaterals
                .find((c) => c.collateralAssetId === collateralAssetId)
                ?.valid.some((l) => l.pair.debtAssetId === pair.debtAssetId)
            const debtAssetId = keepsDebt
              ? pair.debtAssetId
              : getDefaultDebt(collateralAssetId, LOOPER_PAIRS, collaterals)
            if (debtAssetId) onPairChange(collateralAssetId, debtAssetId)
          }}
          onClose={() => setPicker(null)}
        />
      )}
      {picker === "debt" && (
        <DebtPickerModal
          title={side && t("common:selectAsset")}
          debts={debtOptions}
          selectedId={pair.debtAssetId}
          onSelect={(debtAssetId) =>
            onPairChange(pair.collateralAssetId, debtAssetId)
          }
          onClose={() => setPicker(null)}
        />
      )}
    </FormProvider>
  )
}
