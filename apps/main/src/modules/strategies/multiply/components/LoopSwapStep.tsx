import {
  AssetInput,
  Box,
  Flex,
  LoadingButton,
  Spinner,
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
import { TransactionStatusText } from "@/components/TransactionStatus"
import {
  type AssetDisplay,
  useResolveAssetDisplay,
} from "@/modules/money-market/reserves/useReserveDisplay"
import { useLoopSwapStepForm } from "@/modules/strategies/multiply/components/LoopSwapStep.form"
import { SLoopSwapStep } from "@/modules/strategies/multiply/components/LoopSwapStep.styled"
import { type MultiplyPair } from "@/modules/strategies/multiply/config/pairs"
import {
  useLoopPayOptions,
  useLoopSwap,
  useLoopSwapSubmit,
} from "@/modules/strategies/multiply/hooks/useLoopEntry"
import { TradeFormShell } from "@/modules/trade/swap/components/TradeFormShell/TradeFormShell"
import { SwapSummary } from "@/modules/trade/swap/sections/XcSwap/components/Summary/SwapSummary"
import { useAssets } from "@/providers/assetsProvider"
import { percentageOf, scaleHuman } from "@/utils/formatting"

type Props = {
  pair: MultiplyPair
  /** the swap went out; the host hides its way back until it lands */
  onPendingChange?: (isPending: boolean) => void
  /** the swap landed: what it bought, in the collateral */
  onSwapped: (amount: string) => void
}

/**
 * Swaps another asset into the loop's collateral on its own transaction,
 * laid out as the swap form, then waits for it in place of the form. The
 * form keeps its values, so a failed swap comes back to them.
 */
export const LoopSwapStep: React.FC<Props> = ({
  pair,
  onPendingChange,
  onSwapped,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const submit = useLoopSwapSubmit(pair, onSwapped)
  const isPending = !!submit.sent
  // leaving the step (the swap landed) ends what the host was told
  useEffect(() => {
    onPendingChange?.(isPending)
    return () => onPendingChange?.(false)
  }, [isPending, onPendingChange])
  const { getAssetWithFallback } = useAssets()
  const { getTransferableBalance } = useAccountBalances()
  // the collateral as the looper shows it (HUSDT, not its pool share)
  const collateralDisplay = useResolveAssetDisplay()(pair.collateralAssetId)
  const collateral = {
    ...getAssetWithFallback(pair.collateralAssetId),
    symbol: collateralDisplay.symbol,
  }
  const { payOptions, isLoading: isOptionsLoading } = useLoopPayOptions(pair)
  const [picked, setPicked] = useState<string>()
  const [isPicking, setIsPicking] = useState(false)
  // defaults to the option worth most, once balances have sorted them
  const payAssetId =
    picked ?? (isOptionsLoading ? undefined : payOptions[0]?.id)

  // the swap needs the amount before the form (whose schema needs the max)
  // exists, so the typed field's value is mirrored here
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

  // a buy is quoted for what it costs; the sell field (and its max) gets it
  useEffect(() => {
    if (!isBuy || swap.isTradeLoading) return
    setValue("amount", swap.quotedIn, { shouldValidate: !!swap.quotedIn })
  }, [isBuy, swap.isTradeLoading, swap.quotedIn, setValue])

  // a balance landing moves the max; the amount is checked against it again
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
                          ? t("multiply.open.noRoute", {
                              symbol: payAsset.symbol,
                            })
                          : undefined)
                      }
                    />
                  )}
                />
              </Box>

              {/* the swap only goes into the collateral: no flipping */}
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
            // the amount was in the previous asset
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

type LoopSwapPendingProps = {
  collateral: AssetDisplay
}

/**
 * The multi-transaction flow's pending screen, with the collateral coming in
 * inside the spinner.
 */
const LoopSwapPending: React.FC<LoopSwapPendingProps> = ({ collateral }) => {
  const { t } = useTranslation(["strategies", "common"])
  return (
    <Flex direction="column" justify="center" align="center" gap="base" p="xl">
      <Box position="relative">
        <Spinner size="3xl" />
        <Flex
          position="absolute"
          top={0}
          right={0}
          bottom={0}
          left={0}
          align="center"
          justify="center"
        >
          <AssetLogo
            id={collateral.logoId}
            size="extra-large"
            hideChain
            collapsed
          />
        </Flex>
      </Box>
      <TransactionStatusText
        title={t("multiply.swap.pending.title", { symbol: collateral.symbol })}
        description={t("multiply.swap.pending.description")}
      />
    </Flex>
  )
}
