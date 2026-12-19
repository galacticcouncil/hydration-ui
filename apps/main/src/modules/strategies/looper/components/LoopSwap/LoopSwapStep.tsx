import {
  AssetInput,
  Box,
  LoadingButton,
  Stack,
} from "@galacticcouncil/ui/components"
import { useEffect, useState } from "react"
import { Controller } from "react-hook-form"
import { useTranslation } from "react-i18next"

import { useAccountBalances } from "@/api/balances"
import { AssetLogo } from "@/components/AssetLogo"
import { useDisplayAssetPrice } from "@/components/AssetPrice"
import { AssetSelectModal } from "@/components/AssetSelectModal"
import { TradeAssetSwitcher } from "@/components/AssetSwitcher/TradeAssetSwitcher"
import { AuthorizedAction } from "@/components/AuthorizedAction/AuthorizedAction"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { LoopSwapPending } from "@/modules/strategies/looper/components/LoopSwap/LoopSwapPending"
import { useLoopSwapStepForm } from "@/modules/strategies/looper/components/LoopSwap/LoopSwapStep.form"
import { SLoopSwapStep } from "@/modules/strategies/looper/components/LoopSwap/LoopSwapStep.styled"
import { type LooperPair } from "@/modules/strategies/looper/config/pairs"
import {
  useLoopPayOptions,
  useLoopSwap,
  useLoopSwapSubmit,
} from "@/modules/strategies/looper/hooks/useLoopEntry"
import { TradeFormShell } from "@/modules/trade/swap/components/TradeFormShell/TradeFormShell"
import { SwapSummary } from "@/modules/trade/swap/sections/XcSwap/components/Summary/SwapSummary"
import { useAssets } from "@/providers/assetsProvider"
import { percentageOf, scaleHuman } from "@/utils/formatting"

type LoopSwapStepProps = {
  pair: LooperPair
  onPendingChange?: (isPending: boolean) => void
  onSwapped: (amount: string) => void
}

export const LoopSwapStep: React.FC<LoopSwapStepProps> = ({
  pair,
  onPendingChange,
  onSwapped,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const submit = useLoopSwapSubmit(pair, onSwapped)
  const isPending = !!submit.sent
  useEffect(() => {
    onPendingChange?.(isPending)
    return () => onPendingChange?.(false)
  }, [isPending, onPendingChange])
  const { getAssetWithFallback } = useAssets()
  const { getTransferableBalance } = useAccountBalances()
  const collateralDisplay = useResolveAssetDisplay()(pair.collateralAssetId)
  const collateral = {
    ...getAssetWithFallback(pair.collateralAssetId),
    symbol: collateralDisplay.symbol,
  }
  const { payOptions, isLoading: isOptionsLoading } = useLoopPayOptions(pair)
  const [picked, setPicked] = useState<string>()
  const [isPicking, setIsPicking] = useState(false)
  const payAssetId =
    picked ?? (isOptionsLoading ? undefined : payOptions[0]?.id)

  const [quoteInput, setQuoteInput] = useState<{
    type: "sell" | "buy"
    amount: string
  }>({ type: "sell", amount: "" })
  const swap = useLoopSwap(pair, payAssetId, quoteInput.amount, quoteInput.type)
  const form = useLoopSwapStepForm({ maxBalance: swap.max })
  const { control, handleSubmit, watch, formState, getValues, setValue } = form
  const [amount, buyAmount, type] = watch(["amount", "buyAmount", "type"])
  const isBuy = type === "buy"
  useEffect(
    () => setQuoteInput({ type, amount: isBuy ? buyAmount : amount }),
    [type, isBuy, amount, buyAmount],
  )

  useEffect(() => {
    if (!isBuy || swap.isTradeLoading) return
    setValue("amount", swap.quotedIn, { shouldValidate: !!swap.quotedIn })
  }, [isBuy, swap.isTradeLoading, swap.quotedIn, setValue])

  useEffect(() => {
    if (getValues("amount")) form.trigger("amount")
  }, [swap.max, getValues, form])

  const payAsset = swap.payAsset
  const receiveAmount = isBuy ? buyAmount : swap.quoted
  const [receiveDisplay, { isLoading: isReceiveDisplayLoading }] =
    useDisplayAssetPrice(collateral.id, receiveAmount || "0")
  const canSwap =
    !!payAssetId && formState.isValid && swap.isReady && !submit.isSigning

  if (isPending) return <LoopSwapPending collateral={collateralDisplay} />

  return (
    <SLoopSwapStep>
      <form
        onSubmit={handleSubmit(({ amount }) => {
          if (canSwap && payAssetId && swap.swapTx)
            submit.send({
              swap: { payAssetId, amount },
              tx: swap.swapTx,
            })
        })}
      >
        <TradeFormShell
          fields={
            <Stack>
              <Box py="l">
                <Controller
                  control={control}
                  name="amount"
                  render={({ field, fieldState }) => (
                    <AssetInput
                      label={t("common:sell")}
                      asset={
                        payAssetId
                          ? {
                              symbol: payAsset.symbol,
                              icon: <AssetLogo id={payAsset.id} />,
                            }
                          : null
                      }
                      isLoading={!payAssetId && isOptionsLoading}
                      onAssetClick={() => setIsPicking(true)}
                      value={field.value}
                      onChange={(value) => {
                        setValue("type", "sell")
                        field.onChange(value)
                      }}
                      isValueLoading={isBuy && swap.isTradeLoading}
                      displayValue={t("common:currency", {
                        value: Number(field.value || 0) * swap.payPriceUsd,
                      })}
                      balance={{
                        label: t("common:balance"),
                        value: t("common:number", { value: swap.max }),
                        onMax: () => {
                          setValue("type", "sell")
                          field.onChange(swap.max)
                        },
                        onPercentage: (percent) => {
                          setValue("type", "sell")
                          field.onChange(
                            percentageOf(swap.max, percent, payAsset.decimals),
                          )
                        },
                        isMaxDisabled: !(Number(swap.max) > 0),
                      }}
                      amountError={
                        fieldState.error?.message ??
                        (swap.noRoute
                          ? t("looper.open.noRoute", {
                              symbol: payAsset.symbol,
                            })
                          : undefined)
                      }
                    />
                  )}
                />
              </Box>

              <TradeAssetSwitcher
                assetInId={payAssetId ?? ""}
                assetOutId={collateral.id}
                symbolOut={collateral.symbol}
                price={null}
              />

              <Box py="l">
                <AssetInput
                  label={t("common:buy")}
                  asset={{
                    symbol: collateral.symbol,
                    icon: <AssetLogo id={collateralDisplay.logoId} />,
                  }}
                  value={receiveAmount}
                  onChange={(value) => {
                    setValue("type", "buy")
                    setValue("buyAmount", value)
                  }}
                  isValueLoading={!isBuy && swap.isTradeLoading}
                  displayValue={receiveDisplay}
                  isDisplayValueLoading={
                    swap.isTradeLoading || isReceiveDisplayLoading
                  }
                  balance={{
                    label: t("common:balance"),
                    value: t("common:number", {
                      value: scaleHuman(
                        getTransferableBalance(collateral.id),
                        collateral.decimals,
                      ),
                    }),
                  }}
                />
              </Box>
            </Stack>
          }
          submit={
            <AuthorizedAction size="large" width="100%">
              <LoadingButton
                type="submit"
                size="large"
                width="100%"
                isLoading={submit.isSigning}
                disabled={!canSwap}
              >
                {t("common:swap")}
              </LoadingButton>
            </AuthorizedAction>
          }
          summary={
            swap.swap && (
              <SwapSummary
                swap={swap.swap}
                healthFactor={undefined}
                sellAsset={payAsset}
                buyAsset={collateral}
              />
            )
          }
        />
      </form>

      {isPicking && (
        <AssetSelectModal
          open
          onOpenChange={(open) => !open && setIsPicking(false)}
          assets={payOptions}
          sortedAssets={payOptions}
          selectedAssetId={payAssetId}
          onSelect={(asset) => {
            if (asset.id !== payAssetId) {
              setValue("amount", "")
              setValue("buyAmount", "")
              setValue("type", "sell")
            }
            setPicked(asset.id)
          }}
        />
      )}
    </SLoopSwapStep>
  )
}
