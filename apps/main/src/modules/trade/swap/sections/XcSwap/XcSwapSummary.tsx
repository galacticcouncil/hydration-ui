import {
  CollapsibleContent,
  CollapsibleRoot,
  Flex,
  Stack,
  Summary,
  SummaryRowDisplayValue,
  SummaryRowValue,
} from "@galacticcouncil/ui/components"
import {
  DEFAULT_FLOOR_BPS,
  FILL_TOLERANCE_BPS,
  XcIntentsTrade,
} from "@galacticcouncil/xc-intents"
import Big from "big.js"
import { produce } from "immer"
import { useFormContext } from "react-hook-form"
import { useTranslation } from "react-i18next"

import { Trade, TradeOrder } from "@/api/trade"
import { useDisplayAssetPrice } from "@/components/AssetPrice"
import { SwapSummaryRow } from "@/modules/trade/swap/components/SwapSummaryRow"
import { CalculatedAmountSummaryRow } from "@/modules/trade/swap/sections/XcSwap/components/Summary/CalculatedAmountSummaryRow"
import { FeesTooltip } from "@/modules/trade/swap/sections/XcSwap/components/Summary/FeesTooltip"
import { SwapSummary } from "@/modules/trade/swap/sections/XcSwap/components/Summary/SwapSummary"
import { TwapSummary } from "@/modules/trade/swap/sections/XcSwap/components/Summary/TwapSummary"
import { useOnChainTradeAssets } from "@/modules/trade/swap/sections/XcSwap/hooks/useOnChainTradeAssets"
import { XcSwapFormValues } from "@/modules/trade/swap/sections/XcSwap/hooks/useXcSwapForm"
import { getXcSwapTradeAmounts } from "@/modules/trade/swap/sections/XcSwap/lib/xcSwapTradeAmounts"
import { useXcSwap } from "@/modules/trade/swap/sections/XcSwap/XcSwapProvider"
import { SwapSectionSeparator } from "@/modules/trade/swap/SwapPage.styled"
import { useAssets } from "@/providers/assetsProvider"
import { useTradeSettings } from "@/states/tradeSettings"
import { NATIVE_EVM_ASSET_ID } from "@/utils/consts"
import { maxBalanceError } from "@/utils/validators"

export const XcSwapSummary = () => {
  const { quote } = useXcSwap()

  if (quote?.kind === "oc") {
    return <OnChainSummary swap={quote.swap} twap={quote.twap} />
  }

  if (quote?.kind === "xc") {
    return <CrossChainSummary swap={quote.swap} />
  }

  return null
}

const OnChainSummary = ({
  swap,
  twap,
}: {
  readonly swap: Trade
  readonly twap: TradeOrder | undefined
}) => {
  const { healthFactor } = useXcSwap()
  const { watch, formState } = useFormContext<XcSwapFormValues>()
  const { sellAsset, buyAsset } = useOnChainTradeAssets()

  const isSingleTrade = watch("isSingleTrade")

  if (!isSingleTrade && twap) {
    return (
      <TwapSummary
        swap={swap}
        twap={twap}
        healthFactor={healthFactor}
        sellAsset={sellAsset}
        buyAsset={buyAsset}
      />
    )
  }

  const isHealthFactorShown =
    formState.errors.sellAmount?.message !== maxBalanceError

  return (
    <SwapSummary
      swap={swap}
      healthFactor={isHealthFactorShown ? healthFactor : undefined}
      sellAsset={sellAsset}
      buyAsset={buyAsset}
    />
  )
}

const CrossChainSummary = ({ swap }: { readonly swap: XcIntentsTrade }) => {
  const { t } = useTranslation(["common", "trade"])
  const { update: updateTradeSettings, ...tradeSettings } = useTradeSettings()
  const { destSpotPrice } = useXcSwap()
  const { watch } = useFormContext<XcSwapFormValues>()
  const { getAsset } = useAssets()
  const weth = getAsset(NATIVE_EVM_ASSET_ID)

  const {
    general: { isSummaryExpanded },
  } = tradeSettings

  const changeSummaryExpanded = (isSummaryExpanded: boolean) =>
    updateTradeSettings(
      produce(tradeSettings, (draft) => {
        draft.general.isSummaryExpanded = isSummaryExpanded
      }),
    )

  const sellAsset = watch("sellAsset")
  const { symbol } = swap.destination
  const {
    amountOut,
    minAmountOut,
    relayFee,
    maxRelayFee,
    deliveryFee,
    payoutFee,
  } = getXcSwapTradeAmounts(swap, {
    sellDecimals: sellAsset?.decimals ?? 0,
    destDecimals: swap.destination.decimals,
    wethDecimals: weth?.decimals ?? 18,
  })

  const [relayFeeDisplay, { price: relayFeeUsd, isValid: isRelayPriceValid }] =
    useDisplayAssetPrice(NATIVE_EVM_ASSET_ID, relayFee)
  const [deliveryFeeDisplay, { price: deliveryFeeUsd }] = useDisplayAssetPrice(
    NATIVE_EVM_ASSET_ID,
    deliveryFee,
  )
  const [maxRelayFeeDisplay] = useDisplayAssetPrice(
    NATIVE_EVM_ASSET_ID,
    maxRelayFee,
  )
  // Kraken USD price of the destination coin (BTC, ZEC, NEAR)
  const toUsd = (amount: string) =>
    destSpotPrice ? Big(amount).times(destSpotPrice).toString() : null
  const payoutFeeUsd = swap.fees.payout > 0n ? toUsd(payoutFee) : "0"

  const totalFee =
    isRelayPriceValid && payoutFeeUsd !== null
      ? t("currency", {
          value: Big(relayFeeUsd)
            .plus(deliveryFeeUsd)
            .plus(payoutFeeUsd)
            .toString(),
        })
      : "-"

  const renderUsd = (amount: string) => {
    const usd = toUsd(amount)
    return usd
      ? t("parenthesized", { value: t("currency", { value: usd }) })
      : null
  }

  // The floor under the live rate, plus the router's fill tolerance
  const floorPct =
    100 -
    (100 - DEFAULT_FLOOR_BPS / 100) * (1 - Number(FILL_TOLERANCE_BPS) / 10_000)

  return (
    <Summary rowHeight="tight" separated={false}>
      <CollapsibleRoot
        open={isSummaryExpanded}
        onOpenChange={changeSummaryExpanded}
      >
        <CalculatedAmountSummaryRow
          label={t("trade:xc.swap.summary.guaranteedMin")}
          tooltip={t("trade:xc.swap.summary.guaranteedMin.tooltip", {
            symbol,
            floor: floorPct,
          })}
          amount={t("currency", { value: minAmountOut, symbol })}
          amountDisplay={renderUsd(minAmountOut)}
          isLoading={false}
          isExpanded={isSummaryExpanded}
          onIsExpandedChange={changeSummaryExpanded}
        />
        <CollapsibleContent
          asChild
          sx={{ overflow: "hidden", mx: "-xl", px: "xl" }}
        >
          <Stack
            separated
            separator={<SwapSectionSeparator />}
            withLeadingSeparator
          >
            <SwapSummaryRow
              label={t("trade:xc.swap.summary.expectedOut")}
              content={
                <Flex gap="s" align="center" justify="flex-end">
                  <SummaryRowValue>
                    {t("currency", { value: amountOut, symbol })}
                  </SummaryRowValue>
                  <SummaryRowDisplayValue>
                    {renderUsd(amountOut)}
                  </SummaryRowDisplayValue>
                </Flex>
              }
            />
            <SwapSummaryRow
              label={t("trade:xc.twap.summary.fees")}
              tooltip={
                <FeesTooltip
                  rows={[
                    {
                      label: t("trade:xc.twap.summary.feesTooltip.relay"),
                      amount: t("currency", { value: relayFee, symbol: "ETH" }),
                      usd: relayFeeDisplay,
                    },
                    ...(Big(deliveryFee).gt(0)
                      ? [
                          {
                            label: t(
                              "trade:xc.twap.summary.feesTooltip.delivery",
                            ),
                            amount: t("currency", {
                              value: deliveryFee,
                              symbol: "ETH",
                            }),
                            usd: deliveryFeeDisplay,
                          },
                        ]
                      : []),
                    {
                      label: t("trade:xc.twap.summary.feesTooltip.payout"),
                      amount: t("currency", { value: payoutFee, symbol }),
                      usd:
                        payoutFeeUsd !== null
                          ? t("currency", { value: payoutFeeUsd })
                          : "-",
                    },
                  ]}
                  note={t("trade:xc.twap.summary.feesTooltip.ceiling", {
                    amount: t("currency", {
                      value: maxRelayFee,
                      symbol: "ETH",
                    }),
                    usd: maxRelayFeeDisplay,
                  })}
                />
              }
              content={<SummaryRowValue>{totalFee}</SummaryRowValue>}
            />
          </Stack>
        </CollapsibleContent>
      </CollapsibleRoot>
    </Summary>
  )
}
