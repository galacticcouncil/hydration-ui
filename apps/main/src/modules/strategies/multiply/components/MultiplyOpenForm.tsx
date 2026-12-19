import { type ReserveSummary } from "@galacticcouncil/money-market/types"
import {
  Alert,
  AssetButton,
  AssetInput,
  Box,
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
import { formatUnits } from "viem"

import { useAccountBalances } from "@/api/balances/account.hooks"
import { bestSellQuery } from "@/api/trade"
import { AssetLogo } from "@/components/AssetLogo"
import { AuthorizedAction } from "@/components/AuthorizedAction/AuthorizedAction"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { TradeLimitEditor } from "@/modules/liquidity/components/TradeLimitRow/TradeLimitEditor"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { CollateralPickerModal } from "@/modules/strategies/multiply/components/CollateralPickerModal"
import { DebtPickerModal } from "@/modules/strategies/multiply/components/DebtPickerModal"
import { LoopSwapStep } from "@/modules/strategies/multiply/components/LoopSwapStep"
import { LoopSwapStrip } from "@/modules/strategies/multiply/components/LoopSwapStrip"
import { useMultiplyOpenForm } from "@/modules/strategies/multiply/components/MultiplyOpenForm.form"
import { MultiplyPositionPreview } from "@/modules/strategies/multiply/components/MultiplyPositionPreview"
import { MultiplySwapResult } from "@/modules/strategies/multiply/components/MultiplySwapResult"
import { TradePositionPreview } from "@/modules/strategies/multiply/components/TradePositionPreview"
import {
  MULTIPLY_LEVERAGE_STEP,
  MULTIPLY_MIN_LEVERAGE,
  MULTIPLY_MIN_SHORT_LEVERAGE,
} from "@/modules/strategies/multiply/config/constants"
import {
  findLoopGroup,
  isOfferedInGroup,
  isYieldLoopEnabled,
  MULTIPLY_PAIRS,
  type MultiplyPair,
  type TradeSide,
} from "@/modules/strategies/multiply/config/pairs"
import { useFactoryMaxLeverage } from "@/modules/strategies/multiply/hooks/useLooperFactory"
import { useLoopFillCheck } from "@/modules/strategies/multiply/hooks/useLoopFills"
import {
  getDebtOptions,
  useLoopOptions,
} from "@/modules/strategies/multiply/hooks/useLoopOptions"
import { type MultiplyPairMetrics } from "@/modules/strategies/multiply/hooks/useMultiplyPairMetrics"
import { useOpenMultiplyPosition } from "@/modules/strategies/multiply/hooks/useOpenMultiplyPosition"
import { type PairRisk } from "@/modules/strategies/multiply/hooks/usePairRiskLevels"
import { usePayMaxBalance } from "@/modules/strategies/multiply/hooks/usePayAsset"
import { pickAlerts } from "@/modules/strategies/multiply/utils/alerts"
import {
  getDefaultDebt,
  summarizeCollaterals,
} from "@/modules/strategies/multiply/utils/loops"
import { getLeverageMarks } from "@/modules/strategies/multiply/utils/marks"
import {
  getCapRoom,
  getEntryCost,
  getMaxDeposit,
  projectMultiplyPosition,
} from "@/modules/strategies/multiply/utils/projection"
import {
  getShortDeposit,
  getShortSize,
  getShownLeverage,
  getTradeGroup,
  getTradeSide,
} from "@/modules/strategies/multiply/utils/trade"
import { useAssets } from "@/providers/assetsProvider"
import { useRpcProvider } from "@/providers/rpcProvider"
import {
  LOOPER_SLIPPAGE_OPTIONS,
  looperSlippageSchema,
  useLooperSettings,
} from "@/states/looperSettings"
import { percentageOf } from "@/utils/formatting"

type MultiplyOpenFormProps = {
  pair: MultiplyPair
  metrics?: MultiplyPairMetrics | null
  risk: PairRisk | null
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

export const MultiplyOpenForm: React.FC<MultiplyOpenFormProps> = ({
  pair,
  metrics,
  risk,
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
  const { t } = useTranslation(["strategies", "common"])
  const { getAssetWithFallback } = useAssets()
  const display = useResolveAssetDisplay()
  const { account } = useAccount()
  const { getTransferableBalance, isBalanceLoading } = useAccountBalances()
  const rpc = useRpcProvider()
  const {
    data: factoryMaxLeverage,
    isPending: isFactoryMaxPending,
    isPlaceholderData: isFactoryMaxStale,
  } = useFactoryMaxLeverage(pair)
  const isSliderLoading = isLoading || isFactoryMaxPending
  const openMutation = useOpenMultiplyPosition(pair)
  const isPending = openMutation.isPending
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

  const { maxBalance: balance, isResolved: isBalanceResolved } =
    usePayMaxBalance(pair)
  const canSwap = !isBalanceLoading && Big(balance).eq(0)
  const [isSwapModalOpen, setIsSwapModalOpen] = useState(false)
  const setSwapOpen = onSwapStepChange ?? setIsSwapModalOpen
  const hasFeeBudget = getTransferableBalance(pair.feeAssetId) >= pair.feeBudget

  const minLeverage =
    getTradeSide(pair) === "short"
      ? MULTIPLY_MIN_SHORT_LEVERAGE
      : MULTIPLY_MIN_LEVERAGE
  const metricsMaxLeverage = metrics?.maxLeverage ?? minLeverage
  const maxLeverage = factoryMaxLeverage
    ? Math.min(metricsMaxLeverage, factoryMaxLeverage)
    : metricsMaxLeverage

  const form = useMultiplyOpenForm({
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

  const projection = projectMultiplyPosition({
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
    t("cards.multiply.leverage", { value: getShownLeverage(pair, value) })
  const feeBudget = formatUnits(pair.feeBudget, feeAsset.decimals)

  const fillCheck = useLoopFillCheck(pair, projection.debtUsd, {
    collateralPriceUsd,
    debtPriceUsd,
  })
  const cantFill = fillCheck.data ? !fillCheck.data.fills : false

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
    !cantFill &&
    !overMax &&
    isBalanceResolved &&
    Big(amount || "0").lte(balance) &&
    !isPending

  const alerts = pickAlerts([
    metrics?.unavailableReason && {
      blocks: true,
      variant: "error",
      description: t(`multiply.unavailable.${metrics.unavailableReason}`, {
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
        description: t("multiply.open.feeBudgetLow", {
          amount: feeBudget,
          symbol: feeAsset.symbol,
        }),
      },
    overMax && {
      blocks: true,
      variant: "error",
      description:
        side === "short"
          ? t("multiply.trade.short.maxAmount", {
              amount: getShortSize(
                maxDeposit.toString(),
                shortPrices,
                SHORT_SIZE_DECIMALS,
              ),
              symbol: debt.symbol,
            })
          : t(
              side
                ? "multiply.trade.long.maxAmount"
                : "multiply.open.maxAmount",
              { amount: maxDeposit, symbol: collateral.symbol },
            ),
    },
    cantFill && {
      blocks: true,
      variant: "error",
      description: t("multiply.open.cantFill", { slippage }),
    },
  ])

  const amountNum = Number(amount || 0)
  const openLabel = side
    ? t(`multiply.trade.${side}.cta`)
    : t("multiply.open.cta")
  const ctaLabel = (() => {
    if (isLoading) return openLabel
    if (metrics?.unavailableReason)
      return side
        ? t(`multiply.trade.${side}.unavailable`)
        : t("multiply.open.ctaState.unavailable")
    if (!(amountNum > 0)) return t("multiply.open.ctaState.enterAmount")
    if (amountNum > Number(balance))
      return t("multiply.open.ctaState.insufficientBalance", {
        symbol: collateral.symbol,
      })
    if (overMax || cantFill) return t("multiply.open.ctaState.tooLarge")
    if (!hasFeeBudget)
      return t("multiply.open.ctaState.feeBudget", { symbol: feeAsset.symbol })
    return openLabel
  })()

  const onSwapped = (received: string) => {
    setTypedSize(null)
    setValue("amount", received, { shouldValidate: true })
    setSwapOpen(false)
  }

  const onSubmit = handleSubmit(({ amount, leverage }) => {
    if (!canSubmit) return
    openMutation.mutate(
      {
        amount,
        leverage,
        collateralPriceInDebt: collateralPriceUsd / debtPriceUsd,
      },
      { onSuccess },
    )
  })

  if (swapStep)
    return (
      <LoopSwapStep
        pair={pair}
        onPendingChange={onSwapPendingChange}
        onSwapped={onSwapped}
      />
    )

  const preview = {
    leverage,
    collateral,
    debt,
    supplyApy: metrics?.supplyApy ?? 0,
    borrowApy: metrics?.borrowApy ?? 0,
    risk,
    projection,
    isLoading,
  }
  const debtAsset = {
    symbol: debt.symbol,
    icon: <AssetLogo id={debt.logoId} />,
  }
  const depositLabel =
    side === "long"
      ? t("multiply.group.long")
      : side === "short"
        ? t("multiply.trade.margin")
        : t("multiply.open.collateral")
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
              label={t("multiply.group.short")}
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
              <FormLabel>{t("multiply.custom.step.borrow")}</FormLabel>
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
              {t("multiply.open.leverage")}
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
                    step={MULTIPLY_LEVERAGE_STEP}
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
          <MultiplyPositionPreview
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
                  label={t("multiply.open.totalCollateral")}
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
                  label={t("multiply.open.totalDebt")}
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
                    description={t("multiply.open.tradeLimit.description")}
                    disabled={isPending}
                  />
                }
              />
              <SummaryRow
                label={
                  entryCost && entryCost.cost < 0
                    ? t("multiply.open.entryGain")
                    : t("multiply.open.entryCost")
                }
                tooltip={t("multiply.open.entryTooltip")}
                loading={isEntryQuoteLoading}
                content={
                  entryCost ? (
                    <MultiplySwapResult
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
                label={t("multiply.open.feeBudget")}
                tooltip={t("multiply.open.feeBudgetTooltip", {
                  symbol: feeAsset.symbol,
                })}
                content={t("common:currency", {
                  value: feeBudget,
                  symbol: feeAsset.symbol,
                })}
              />
            </Summary>
          </CollapsibleContent>
        </CollapsibleRoot>
      </form>

      {isSwapModalOpen && (
        <Modal variant="popup" open onOpenChange={setIsSwapModalOpen}>
          <ModalHeader
            title={t("multiply.swap.title", { symbol: collateral.symbol })}
          />
          <ModalBody>
            <LoopSwapStep pair={pair} onSwapped={onSwapped} />
          </ModalBody>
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
              : getDefaultDebt(collateralAssetId, MULTIPLY_PAIRS, collaterals)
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
