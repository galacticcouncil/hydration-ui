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
  Separator,
  Skeleton,
  Slider,
  Stack,
  Summary,
  SummaryRow,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useAccount } from "@galacticcouncil/web3-connect"
import { useQuery } from "@tanstack/react-query"
import Big from "big.js"
import { useEffect, useState } from "react"
import { Controller, FormProvider } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { formatUnits } from "viem"

import { useAccountBalances } from "@/api/balances/account.hooks"
import { bestSellQuery } from "@/api/trade"
import { AssetLogo } from "@/components/AssetLogo"
import { AuthorizedAction } from "@/components/AuthorizedAction/AuthorizedAction"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { TradeLimitEditor } from "@/modules/liquidity/components/TradeLimitRow/TradeLimitRow"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { LoopSwapStep } from "@/modules/strategies/multiply/components/LoopSwapStep"
import { LoopSwapStrip } from "@/modules/strategies/multiply/components/LoopSwapStrip"
import { useMoneyMarketFundingAlerts } from "@/modules/strategies/multiply/components/moneyMarketFundingAlerts"
import { MultiplyLiquidation } from "@/modules/strategies/multiply/components/MultiplyLiquidation"
import { useMultiplyOpenForm } from "@/modules/strategies/multiply/components/MultiplyOpenForm.form"
import {
  CollateralPickerModal,
  DebtPickerModal,
} from "@/modules/strategies/multiply/components/MultiplyPairPickers"
import { MultiplyPositionPreview } from "@/modules/strategies/multiply/components/MultiplyPositionPreview"
import { MultiplySwapResult } from "@/modules/strategies/multiply/components/MultiplySwapResult"
import {
  MULTIPLY_DEFAULT_LEVERAGE,
  MULTIPLY_LEVERAGE_STEP,
  MULTIPLY_MIN_LEVERAGE,
} from "@/modules/strategies/multiply/config/constants"
import {
  findLoopGroup,
  isInGroup,
  isStableAsset,
  MULTIPLY_PAIRS,
  type MultiplyPair,
} from "@/modules/strategies/multiply/config/pairs"
import { useIsLoopSwapCapable } from "@/modules/strategies/multiply/hooks/useLoopEntry"
import { useFactoryMaxLeverage } from "@/modules/strategies/multiply/hooks/useLooperFactory"
import { useLoopFillCheck } from "@/modules/strategies/multiply/hooks/useLoopFills"
import {
  getDebtOptions,
  useLoopOptions,
} from "@/modules/strategies/multiply/hooks/useLoopOptions"
import { useMoneyMarketFunding } from "@/modules/strategies/multiply/hooks/useMoneyMarketFunding"
import { type MultiplyPairMetrics } from "@/modules/strategies/multiply/hooks/useMultiplyPairMetrics"
import { useOpenMultiplyPosition } from "@/modules/strategies/multiply/hooks/useOpenMultiplyPosition"
import { type PairRisk } from "@/modules/strategies/multiply/hooks/usePairRiskLevels"
import { pickAlerts } from "@/modules/strategies/multiply/utils/alerts"
import {
  getDefaultDebt,
  summarizeCollaterals,
} from "@/modules/strategies/multiply/utils/loops"
import { getLeverageMarks } from "@/modules/strategies/multiply/utils/marks"
import {
  getCapRoom,
  getEntryCost,
  getLiquidationDisplay,
  getMaxDeposit,
  projectMultiplyPosition,
} from "@/modules/strategies/multiply/utils/projection"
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
  /** metrics and reserves are missing while they load; the form shows skeletons */
  metrics?: MultiplyPairMetrics | null
  risk: PairRisk | null
  collateralReserve?: ReserveSummary | null
  debtReserve?: ReserveSummary | null
  /**
   * Called when the user picks another collateral or debt. Mount the form
   * keyed on the collateral: a new collateral starts a fresh form, a new debt
   * keeps the amount and leverage.
   */
  onPairChange: (collateralAssetId: string, debtAssetId: string) => void
  onSuccess?: () => void
  /** pick collateral and debt only within the pair's loop group */
  restrictToGroup?: boolean
  /**
   * Whether the swap step shows, in place of the form; the host modal draws
   * its header, without a way back while the swap is pending. Without these
   * the form offers no swap.
   */
  swapStep?: boolean
  onSwapStepChange?: (open: boolean) => void
  onSwapPendingChange?: (isPending: boolean) => void
}

// what's left under a cap, or null when uncapped
export const MultiplyOpenForm: React.FC<MultiplyOpenFormProps> = ({
  pair,
  metrics,
  risk,
  collateralReserve,
  debtReserve,
  onPairChange,
  onSuccess,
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
  // the slider's range needs both caps; it would jump if drawn on a fallback
  const isSliderLoading = isLoading || isFactoryMaxPending
  const openMutation = useOpenMultiplyPosition(pair)
  const isPending = openMutation.isPending
  const { slippage, setSlippage } = useLooperSettings()
  // a premade loop's pair picks only within its group; the page form and
  // custom loops from the market
  const group = restrictToGroup
    ? findLoopGroup(pair.collateralAssetId, pair.debtAssetId)
    : undefined
  const { options: marketOptions } = useLoopOptions()
  const options = group
    ? marketOptions?.filter((o) =>
        isInGroup(group, o.pair.collateralAssetId, o.pair.debtAssetId),
      )
    : marketOptions
  const collaterals = options && summarizeCollaterals(options)
  const canPickCollateral = !!collaterals && collaterals.length > 1
  const pickCollateral = () => setPicker("collateral")
  const debtOptions = getDebtOptions(options ?? [], pair.collateralAssetId)
  const [picker, setPicker] = useState<"collateral" | "debt" | null>(null)

  const collateral = display(pair.collateralAssetId)
  const debt = display(pair.debtAssetId)
  const aCollateral = getAssetWithFallback(pair.aCollateralAssetId.toString())
  const feeAsset = display(pair.feeAssetId)

  // the funding needs the amount before the form (whose schema needs the
  // balance) exists, so the field's value is mirrored here
  const [fundedAmount, setFundedAmount] = useState("")
  const funding = useMoneyMarketFunding(pair, fundedAmount)
  // a swap runs in a modal's second step, so only a modal offers one, and
  // only to someone holding none of the collateral
  const isSwapCapable = useIsLoopSwapCapable(pair)
  const canSwap =
    !!onSwapStepChange &&
    isSwapCapable &&
    !isBalanceLoading &&
    Big(funding.balance).eq(0)
  const hasFeeBudget = getTransferableBalance(pair.feeAssetId) >= pair.feeBudget

  const metricsMaxLeverage = metrics?.maxLeverage ?? MULTIPLY_DEFAULT_LEVERAGE
  const maxLeverage = factoryMaxLeverage
    ? Math.min(metricsMaxLeverage, factoryMaxLeverage)
    : metricsMaxLeverage

  const form = useMultiplyOpenForm({
    // the balance shows the whole supply; an amount goes only up to MAX
    maxBalance: funding.max,
    defaultLeverage: Math.min(MULTIPLY_DEFAULT_LEVERAGE, maxLeverage),
  })
  const { control, handleSubmit, watch, formState, getValues, setValue } = form
  const [amount, leverage] = watch(["amount", "leverage"])
  useEffect(() => setFundedAmount(amount), [amount])

  // a fee estimate landing moves the max; the amount is checked against it again
  useEffect(() => {
    if (getValues("amount")) form.trigger("amount")
  }, [funding.max, getValues, form])

  // the max arrives with the metrics and factory, after the form mounts or
  // the debt changes; the placeholder max while metrics load must not clamp
  useEffect(() => {
    if (metrics && !isFactoryMaxStale && getValues("leverage") > maxLeverage)
      setValue("leverage", maxLeverage)
  }, [metrics, maxLeverage, isFactoryMaxStale, getValues, setValue])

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

  const liquidation = getLiquidationDisplay({
    healthFactor: projection.healthFactor,
    collateralPriceUsd,
    debtPriceUsd,
    collateralStable: isStableAsset(pair.collateralAssetId),
    debtStable: isStableAsset(pair.debtAssetId),
  })

  // The ramp swaps the whole debt into collateral; quote it to price the entry.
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
    t("cards.multiply.leverage", { value })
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
    leverage <= maxLeverage &&
    formState.isValid &&
    hasFeeBudget &&
    !metrics?.unavailableReason &&
    !cantFill &&
    !overMax &&
    funding.isResolved &&
    !funding.isBlocked &&
    Big(amount || "0").lte(funding.max) &&
    !isPending

  const fundingAlerts = useMoneyMarketFundingAlerts(funding, collateral.symbol)
  // the most serious first: only the first blocker shows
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
      description: t("multiply.open.maxAmount", {
        amount: maxDeposit,
        symbol: collateral.symbol,
      }),
    },
    cantFill && {
      blocks: true,
      variant: "error",
      description: t("multiply.open.cantFill", { slippage }),
    },
    ...fundingAlerts,
  ])

  const amountNum = Number(amount || 0)
  const ctaLabel = (() => {
    if (isLoading) return t("multiply.open.cta")
    if (metrics?.unavailableReason)
      return t("multiply.open.ctaState.unavailable")
    if (!(amountNum > 0)) return t("multiply.open.ctaState.enterAmount")
    if (amountNum > Number(funding.max))
      return t("multiply.open.ctaState.insufficientBalance", {
        symbol: collateral.symbol,
      })
    if (overMax || cantFill) return t("multiply.open.ctaState.tooLarge")
    if (!hasFeeBudget)
      return t("multiply.open.ctaState.feeBudget", { symbol: feeAsset.symbol })
    return t("multiply.open.cta")
  })()

  const onSwapped = (received: string) => {
    setValue("amount", received, { shouldValidate: true })
    onSwapStepChange?.(false)
  }

  const onSubmit = handleSubmit(({ amount, leverage }) => {
    if (!canSubmit) return
    openMutation.mutate(
      {
        amount,
        withdraw: funding.fromMoneyMarket,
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

  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit}>
        <Box py="primary">
          {canSwap && (
            <Box pb="m">
              <LoopSwapStrip
                collateral={collateral}
                onSwap={() => onSwapStepChange?.(true)}
              />
            </Box>
          )}
          <Controller
            control={control}
            name="amount"
            render={({ field, fieldState }) => (
              <AssetInput
                label={t("multiply.open.collateral")}
                asset={{
                  symbol: collateral.symbol,
                  icon: <AssetLogo id={collateral.logoId} />,
                }}
                onAssetClick={canPickCollateral ? pickCollateral : undefined}
                value={field.value}
                onChange={field.onChange}
                isDisplayValueLoading={isLoading}
                displayValue={t("common:currency", {
                  value: Number(field.value || 0) * collateralPriceUsd,
                })}
                balance={{
                  label: t("common:balance"),
                  value: t("common:number", { value: funding.balance }),
                  // MAX stops where the money market's health factor allows
                  onMax: () => field.onChange(funding.max),
                  onPercentage: (percent) =>
                    field.onChange(
                      percentageOf(funding.max, percent, collateral.decimals),
                    ),
                  isMaxDisabled:
                    !funding.isResolved || !(Number(funding.max) > 0),
                  isLoading: isBalanceLoading,
                }}
                amountError={fieldState.error?.message}
              />
            )}
          />
        </Box>

        <Separator mx="-primary" />

        <Stack gap="m" py="primary">
          <FormLabel>{t("multiply.custom.step.borrow")}</FormLabel>
          <AssetButton
            asset={{
              symbol: debt.symbol,
              icon: <AssetLogo id={debt.logoId} />,
            }}
            onClick={() => setPicker("debt")}
            fullWidth
          />
        </Stack>

        <Separator mx="-primary" />

        <Stack gap="s" py="l">
          <Flex justify="space-between" align="center">
            <Text fs="p3" fw={500} lh="m" color={getToken("text.high")}>
              {t("multiply.open.leverage")}
            </Text>
            <Text fs="p3" fw={500} lh="m" color={getToken("text.high")}>
              {isSliderLoading ? (
                <Skeleton width={32} height="1em" />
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
                    min={MULTIPLY_MIN_LEVERAGE}
                    max={maxLeverage}
                    step={MULTIPLY_LEVERAGE_STEP}
                    value={field.value}
                    onChange={field.onChange}
                    disabled={isSliderLoading}
                    marks={
                      isSliderLoading
                        ? []
                        : getLeverageMarks(
                            MULTIPLY_MIN_LEVERAGE,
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
                height={24}
                align="center"
              >
                <Box
                  width="100%"
                  height={4}
                  borderRadius="full"
                  bg={getToken("details.skeleton")}
                />
              </Flex>
            )}
          </Box>
        </Stack>

        <Separator mx="-primary" />

        <MultiplyPositionPreview
          leverage={leverage}
          collateral={collateral}
          debt={debt}
          supplyApy={metrics?.supplyApy ?? 0}
          borrowApy={metrics?.borrowApy ?? 0}
          risk={risk}
          projection={projection}
          eModeLabel={
            pair.eMode ? (collateralReserve?.eModeLabel ?? null) : null
          }
          isLoading={isLoading}
        />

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
              disabled={!canSubmit}
              disabledVariant="muted"
            >
              {ctaLabel}
            </LoadingButton>
          </AuthorizedAction>
        </Stack>

        <CollapsibleRoot open={formState.isValid && amountNum > 0}>
          <CollapsibleContent>
            <Separator mx="-primary" />
            <Summary
              separator={<Separator mx="-primary" />}
              withTrailingSeparator={false}
              pb="l"
              rowHeight="tight"
            >
              {funding.withdraws && (
                <SummaryRow
                  label={t("multiply.open.fromMoneyMarket")}
                  tooltip={t("multiply.open.fromMoneyMarketTooltip", {
                    symbol: collateral.symbol,
                  })}
                  content={t("common:currency", {
                    value: funding.fromMoneyMarket,
                    symbol: collateral.symbol,
                  })}
                />
              )}
              <SummaryRow
                label={t("multiply.open.totalCollateral")}
                loading={isLoading}
                content={t("common:currency", {
                  prefix: t("common:approx.short"),
                  value: projection.collateral,
                  symbol: collateral.symbol,
                })}
              />
              <SummaryRow
                label={t("multiply.open.totalDebt")}
                loading={isLoading}
                content={t("common:currency", {
                  prefix: t("common:approx.short"),
                  value: projection.debt,
                  symbol: debt.symbol,
                })}
              />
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
                label={t("multiply.open.liquidationPrice")}
                loading={isLoading}
                content={
                  liquidation && (
                    <Text fs="p5" fw={500}>
                      <MultiplyLiquidation
                        liquidation={liquidation}
                        collateral={collateral.symbol}
                        debt={debt.symbol}
                      />
                    </Text>
                  )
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
                    "-"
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

      {picker === "collateral" && collaterals && (
        <CollateralPickerModal
          collaterals={collaterals}
          selectedId={pair.collateralAssetId}
          onSelect={(collateralAssetId) => {
            // in a group, the current debt carries over when it is valid for the new collateral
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
