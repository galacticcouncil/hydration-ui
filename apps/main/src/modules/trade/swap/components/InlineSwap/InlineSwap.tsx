import { RUNTIME_DECIMALS } from "@galacticcouncil/common"
import { Alert, Box, Flex, Stack } from "@galacticcouncil/ui/components"
import { useAccount } from "@galacticcouncil/web3-connect"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import Big from "big.js"
import { useEffect, useMemo, useState } from "react"
import { FormProvider } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { useInterval, useLatest } from "react-use"

import { healthFactorQuery } from "@/api/aave"
import { useAccountBalances } from "@/api/balances"
import { bestBuyQuery, bestSellQuery, TradeType } from "@/api/trade"
import { AssetSelect } from "@/components/AssetSelect/AssetSelect"
import { TradeAssetSwitcher } from "@/components/AssetSwitcher/TradeAssetSwitcher"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { useObservable } from "@/hooks/useObservable"
import { TradeFormShell } from "@/modules/trade/swap/components/TradeFormShell/TradeFormShell"
import { TradeFormSubmit } from "@/modules/trade/swap/components/TradeFormSubmit"
import { SwapSummary } from "@/modules/trade/swap/sections/XcSwap/components/Summary/SwapSummary"
import { TradeWarnings } from "@/modules/trade/swap/sections/XcSwap/components/TradeWarnings"
import { useIsIceSwap } from "@/modules/trade/swap/sections/XcSwap/hooks/useIsIceSwap"
import { useMaxSellAmount } from "@/modules/trade/swap/sections/XcSwap/hooks/useMaxSellAmount"
import {
  MARKET_INTENT_DURATION_MS,
  useSubmitSwap,
} from "@/modules/trade/swap/sections/XcSwap/hooks/useSubmitSwap"
import {
  getOnChainSwapError,
  getOnChainSwapErrorMessage,
} from "@/modules/trade/swap/sections/XcSwap/lib/xcSwapErrorMessages"
import {
  type IntentOutcome,
  watchIntentOutcomes,
} from "@/modules/transactions/utils/toasts/intentOutcomes"
import { useAssets } from "@/providers/assetsProvider"
import { useRpcProvider } from "@/providers/rpcProvider"
import { useTradeSettings } from "@/states/tradeSettings"
import { scaleHuman } from "@/utils/formatting"

import { inlineSwapDefaultValues, useInlineSwapForm } from "./InlineSwap.form"
import { SInlineSwap } from "./InlineSwap.styled"
import {
  getInlineSwapSettlement,
  getInlineSwapSubmitted,
  type InlineSwapSubmitted,
} from "./InlineSwap.utils"
import { InlineSwapPending } from "./InlineSwapPending"

const DEADLINE_CHECK_INTERVAL_MS = 6_000

export type InlineSwapResult = {
  assetIn: string
  assetOut: string
  /** human units */
  amountIn: string
  /** human units */
  amountOut: string
}

type InlineSwapProps = {
  assetIn?: string
  assetOut?: string
  lockAssetIn?: boolean
  lockAssetOut?: boolean
  assetOutDisplay?: { symbol: string; logoId: string }
  /** `amount` in human units */
  reserveBalance?: { assetId: string; amount: string | undefined }
  pendingTitle?: string
  pendingDescription?: string
  onSuccess: (result: InlineSwapResult) => void
  onPendingChange?: (isPending: boolean) => void
}

type PendingSwap = Omit<InlineSwapResult, "amountOut"> & {
  balanceBefore: bigint
  submitted?: InlineSwapSubmitted
}

export const InlineSwap: React.FC<InlineSwapProps> = ({
  assetIn: presetAssetIn,
  assetOut: presetAssetOut,
  lockAssetIn,
  lockAssetOut,
  assetOutDisplay,
  reserveBalance,
  pendingTitle,
  pendingDescription,
  onSuccess,
  onPendingChange,
}) => {
  const { t } = useTranslation(["trade", "common"])
  const rpc = useRpcProvider()
  const { papi, papiClient, isReady } = rpc
  const { account } = useAccount()
  const { tradable, getAsset, getAssetWithFallback } = useAssets()
  const { getTransferableBalance } = useAccountBalances()
  const {
    swap: {
      single: { swapSlippage },
    },
  } = useTradeSettings()

  const [assetIn, setAssetIn] = useState(presetAssetIn ?? "")
  const [assetOut, setAssetOut] = useState(presetAssetOut ?? "")
  const sellAsset = getAsset(assetIn) ?? null
  const buyAsset = getAsset(assetOut) ?? null
  const buyDisplay = lockAssetOut ? assetOutDisplay : undefined

  const { maxSwapSellBalance, isMaxSwapSellBalanceLoading } = useMaxSellAmount({
    assetIn,
    assetOut,
    enabled: !!assetIn && !!assetOut,
  })
  const isReserveLoading =
    reserveBalance?.assetId === assetIn && reserveBalance.amount === undefined
  const isMaxBalanceLoading = isMaxSwapSellBalanceLoading || isReserveLoading
  const maxBalance = (() => {
    if (reserveBalance?.assetId !== assetIn) return maxSwapSellBalance
    if (reserveBalance.amount === undefined) return "0"
    const left = Big(maxSwapSellBalance || "0").minus(reserveBalance.amount)
    return left.gt(0) ? left.toString() : "0"
  })()

  const [isIceSwap, setIsIceSwap] = useState(true)
  const form = useInlineSwapForm({ maxBalance, swapSlippage, isIceSwap })
  const { watch, setValue, getValues, trigger, reset, formState } = form
  const [sellAmount, buyAmount, type] = watch([
    "sellAmount",
    "buyAmount",
    "type",
  ])
  const isBuy = type === TradeType.Buy

  useEffect(() => {
    if (isMaxBalanceLoading || !getValues("sellAmount")) return
    void trigger("sellAmount")
  }, [
    maxBalance,
    isMaxBalanceLoading,
    isIceSwap,
    swapSlippage,
    getValues,
    trigger,
  ])

  const [debouncedAmountIn, isAmountInSynced] = useDebouncedValue(sellAmount)
  const [debouncedAmountOut, isAmountOutSynced] = useDebouncedValue(buyAmount)
  const debouncedInput = isBuy ? debouncedAmountOut : debouncedAmountIn
  const {
    data: trade,
    isLoading: isQuoteLoading,
    isFetching: isQuoteFetching,
    isPlaceholderData,
    error: quoteError,
  } = useQuery({
    ...(isBuy
      ? bestBuyQuery(rpc, { assetIn, assetOut, amountOut: debouncedAmountOut })
      : bestSellQuery(rpc, { assetIn, assetOut, amountIn: debouncedAmountIn })),
    placeholderData: debouncedInput ? keepPreviousData : undefined,
  })
  const swap =
    trade &&
    trade.type === type &&
    String(trade.swaps[0]?.assetIn) === assetIn &&
    String(trade.swaps.at(-1)?.assetOut) === assetOut
      ? trade
      : null
  const isQuoteRefreshing =
    !(isBuy ? isAmountOutSynced : isAmountInSynced) ||
    (isQuoteFetching && isPlaceholderData)

  useEffect(() => {
    if (isQuoteRefreshing) return
    const field = isBuy ? "sellAmount" : "buyAmount"
    const value = !swap
      ? ""
      : isBuy
        ? scaleHuman(swap.amountIn, sellAsset?.decimals ?? 0)
        : scaleHuman(swap.amountOut, buyAsset?.decimals ?? 0)
    if (getValues(field) !== value)
      setValue(field, value, { shouldValidate: true })
  }, [
    swap,
    isBuy,
    isQuoteRefreshing,
    sellAsset?.decimals,
    buyAsset?.decimals,
    getValues,
    setValue,
  ])

  const { isIceSwap: isQuoteIceSwap, isLoading: isIceSwapLoading } =
    useIsIceSwap(swap)
  useEffect(() => {
    setIsIceSwap(!swap || isIceSwapLoading || isQuoteIceSwap)
  }, [swap, isIceSwapLoading, isQuoteIceSwap])

  const { data: healthFactor, isLoading: isHealthFactorQueryLoading } =
    useQuery(
      healthFactorQuery(rpc, {
        fromAsset: sellAsset,
        fromAmount: debouncedAmountIn,
        toAsset: buyAsset,
        toAmount: debouncedAmountOut,
        address: account?.address ?? "",
      }),
    )
  const isHealthFactorLoading =
    isHealthFactorQueryLoading || !isAmountInSynced || !isAmountOutSynced
  const [isRiskAccepted, setIsRiskAccepted] = useState(false)
  const isHealthFactorConsentRequired =
    !!healthFactor &&
    healthFactor.isUserConsentRequired &&
    healthFactor.future < healthFactor.current

  const hasAmount = isBuy ? !!buyAmount : !!sellAmount
  const alert = (() => {
    if (quoteError && hasAmount) return quoteError.message
    const error = swap && getOnChainSwapError(swap)
    return error ? getOnChainSwapErrorMessage(error, t) : undefined
  })()

  const [pending, setPending] = useState<PendingSwap | null>(null)
  const [notice, setNotice] = useState<"unfilled" | "lost" | null>(null)
  const [outcomes, setOutcomes] = useState<IntentOutcome[]>([])
  const [now, setNow] = useState(Date.now)
  const onSuccessRef = useLatest(onSuccess)

  const submit = useSubmitSwap({
    onSuccess: (result) =>
      setPending((p) => {
        if (!p) return p
        const deadline = Date.now() + MARKET_INTENT_DURATION_MS
        return {
          ...p,
          submitted: getInlineSwapSubmitted(result, p.assetOut, deadline),
        }
      }),
    onError: () => setPending(null),
  })

  const outcomes$ = useMemo(
    () =>
      isReady
        ? watchIntentOutcomes(papiClient.blocks$, papi.event.Intent)
        : undefined,
    [isReady, papi, papiClient],
  )
  useObservable(outcomes$, {
    enabled: !!pending,
    onUpdate: (outcome) => setOutcomes((prev) => [...prev, outcome]),
  })
  useInterval(
    () => setNow(Date.now()),
    pending?.submitted?.kind === "intent" ? DEADLINE_CHECK_INTERVAL_MS : null,
  )

  const balanceOut = getTransferableBalance(pending?.assetOut ?? "")
  useEffect(() => {
    if (!pending?.submitted) return
    const settlement = getInlineSwapSettlement({
      submitted: pending.submitted,
      outcomes,
      balanceBefore: pending.balanceBefore,
      balance: balanceOut,
      now,
    })
    if (settlement.status === "pending") return
    setPending(null)
    if (settlement.status !== "success") {
      setNotice(settlement.status)
      return
    }
    reset(inlineSwapDefaultValues)
    onSuccessRef.current({
      assetIn: pending.assetIn,
      assetOut: pending.assetOut,
      amountIn: pending.amountIn,
      amountOut: scaleHuman(
        settlement.amountOut,
        getAssetWithFallback(pending.assetOut).decimals,
      ),
    })
  }, [
    pending,
    outcomes,
    balanceOut,
    now,
    reset,
    onSuccessRef,
    getAssetWithFallback,
  ])

  const isPending = !!pending
  useEffect(() => {
    onPendingChange?.(isPending)
    return () => onPendingChange?.(false)
  }, [isPending, onPendingChange])

  if (pending) {
    const symbol =
      buyDisplay?.symbol ?? getAssetWithFallback(pending.assetOut).symbol
    return (
      <InlineSwapPending
        assetOutId={buyDisplay?.logoId ?? pending.assetOut}
        title={pendingTitle ?? t("inlineSwap.pending.title", { symbol })}
        description={
          pendingDescription ?? t("inlineSwap.pending.description", { symbol })
        }
      />
    )
  }

  const isTradeReady = formState.isValid && !alert && !!swap
  const isHealthFactorCheckSatisfied =
    !isHealthFactorConsentRequired || isRiskAccepted
  const canSubmit =
    isTradeReady &&
    !isQuoteLoading &&
    isHealthFactorCheckSatisfied &&
    !submit.isPending
  const isSubmitLoading =
    submit.isPending ||
    isQuoteRefreshing ||
    (hasAmount && isHealthFactorLoading)

  const onUserChange = () => {
    setIsRiskAccepted(false)
    setNotice(null)
  }
  const pickAsset = (side: "in" | "out", id: string) => {
    onUserChange()
    reset(inlineSwapDefaultValues)
    if (side === "in") setAssetIn(id)
    else setAssetOut(id)
  }
  const switchAssets = () => {
    onUserChange()
    reset({
      sellAmount: buyAmount,
      buyAmount: sellAmount,
      type: isBuy ? TradeType.Sell : TradeType.Buy,
    })
    setAssetIn(assetOut)
    setAssetOut(assetIn)
  }

  return (
    <SInlineSwap>
      <FormProvider {...form}>
        <form
          onSubmit={form.handleSubmit(({ sellAmount, buyAmount, type }) => {
            if (!canSubmit) return
            setNotice(null)
            setOutcomes([])
            submit.mutate(
              {
                sellAsset,
                buyAsset,
                sellAmount,
                buyAmount,
                type,
                isSingleTrade: true,
              },
              {
                onSuccess: () =>
                  setPending({
                    assetIn,
                    assetOut,
                    amountIn: sellAmount,
                    balanceBefore: getTransferableBalance(assetOut),
                  }),
              },
            )
          })}
        >
          <TradeFormShell
            fields={
              <Stack>
                <Box py="l">
                  <AssetSelect
                    label={t("common:sell")}
                    assets={tradable.filter((a) => a.id !== assetOut)}
                    selectedAsset={sellAsset}
                    setSelectedAsset={
                      lockAssetIn ? undefined : (a) => pickAsset("in", a.id)
                    }
                    value={sellAmount}
                    onChange={(value) => {
                      onUserChange()
                      setValue("type", TradeType.Sell)
                      setValue("sellAmount", value, { shouldValidate: true })
                    }}
                    isValueLoading={isBuy && isQuoteRefreshing}
                    amountError={formState.errors.sellAmount?.message}
                    balance={{
                      value: maxBalance,
                      isLoading: isMaxBalanceLoading,
                    }}
                  />
                </Box>

                <TradeAssetSwitcher
                  assetInId={assetIn}
                  assetOutId={assetOut}
                  price={
                    swap?.spotPrice
                      ? scaleHuman(swap.spotPrice, RUNTIME_DECIMALS)
                      : null
                  }
                  switcherDisabled={lockAssetIn || lockAssetOut}
                  onSwitch={switchAssets}
                />

                <Box py="l">
                  <AssetSelect
                    label={t("common:buy")}
                    assets={tradable.filter((a) => a.id !== assetIn)}
                    selectedAsset={
                      buyAsset && buyDisplay
                        ? {
                            ...buyAsset,
                            symbol: buyDisplay.symbol,
                            iconId: buyDisplay.logoId,
                          }
                        : buyAsset
                    }
                    setSelectedAsset={
                      lockAssetOut ? undefined : (a) => pickAsset("out", a.id)
                    }
                    value={buyAmount}
                    onChange={(value) => {
                      onUserChange()
                      setValue("type", TradeType.Buy)
                      setValue("buyAmount", value, { shouldValidate: true })
                    }}
                    isValueLoading={!isBuy && isQuoteRefreshing}
                    amountError={formState.errors.buyAmount?.message}
                    balance={{ onMax: null }}
                  />
                </Box>
              </Stack>
            }
            submit={
              <TradeFormSubmit
                isEnabled={canSubmit}
                isLoading={isSubmitLoading}
                // Drop clicks while loading instead of queueing them: a queued
                // one fires before the derived amount and its health factor
                // catch up with the quote
                isSubmitting={isSubmitLoading}
                disabledLabel={
                  isTradeReady && !isHealthFactorCheckSatisfied
                    ? t("xc.swap.cta.acceptHealthFactor")
                    : undefined
                }
              >
                {t("common:swap")}
              </TradeFormSubmit>
            }
            summary={
              swap && (
                <SwapSummary
                  swap={swap}
                  healthFactor={healthFactor}
                  sellAsset={sellAsset}
                  buyAsset={buyAsset}
                />
              )
            }
          >
            <Flex
              direction="column"
              gap="s"
              py="l"
              sx={{ "&:empty": { display: "none" } }}
            >
              {notice && (
                <Alert
                  variant={notice === "unfilled" ? "warning" : "info"}
                  description={t(`inlineSwap.${notice}`)}
                />
              )}
              {alert && <Alert variant="error" description={alert} />}
              <TradeWarnings
                isFormValid={isTradeReady}
                healthFactor={
                  isHealthFactorConsentRequired &&
                  Big(healthFactor.future).gt(1)
                    ? healthFactor
                    : undefined
                }
                healthFactorRiskAccepted={isRiskAccepted}
                setHealthFactorRiskAccepted={setIsRiskAccepted}
              />
            </Flex>
          </TradeFormShell>
        </form>
      </FormProvider>
    </SInlineSwap>
  )
}
