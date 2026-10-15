import { getTradeLimits, Trade } from "@galacticcouncil/sdk-next/sor"
import {
  CollapsibleContent,
  CollapsibleRoot,
  Flex,
  Stack,
  Summary,
  SummaryRowDisplayValue,
  SummaryRowValue,
} from "@galacticcouncil/ui/components"
import { useAccount } from "@galacticcouncil/web3-connect"
import { produce } from "immer"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { HealthFactorResult } from "@/api/aave"
import { TAssetData } from "@/api/assets"
import { TradeType } from "@/api/trade"
import { useDisplayAssetPrice } from "@/components/AssetPrice"
import { DynamicFee } from "@/components/DynamicFee"
import { HealthFactorChange } from "@/modules/money-market/actions/HealthFactorChange"
import { SwapSummaryRow } from "@/modules/trade/swap/components/SwapSummaryRow"
import { TradeRoutes } from "@/modules/trade/swap/components/TradeRoutes/TradeRoutes"
import { CalculatedAmountSummaryRow } from "@/modules/trade/swap/sections/XcSwap/components/Summary/CalculatedAmountSummaryRow"
import { PriceImpactSummaryRow } from "@/modules/trade/swap/sections/XcSwap/components/Summary/PriceImpactSummaryRow"
import { TradeLimitSummaryRow } from "@/modules/trade/swap/sections/XcSwap/components/Summary/TradeLimitSummaryRow"
import { useIsIceSwap } from "@/modules/trade/swap/sections/XcSwap/hooks/useIsIceSwap"
import { useSwapFee } from "@/modules/trade/swap/sections/XcSwap/hooks/useSwapFee"
import { SwapSectionSeparator } from "@/modules/trade/swap/SwapPage.styled"
import { useAssets } from "@/providers/assetsProvider"
import { useTradeSettings } from "@/states/tradeSettings"
import { scaleHuman } from "@/utils/formatting"
import { getTradeFeeIntervals } from "@/utils/trade"

type Props = {
  readonly swap: Trade
  readonly healthFactor: HealthFactorResult | undefined
  readonly sellAsset: TAssetData | null
  readonly buyAsset: TAssetData | null
}

export const SwapSummary: FC<Props> = ({
  swap,
  healthFactor,
  sellAsset,
  buyAsset,
}) => {
  const { t } = useTranslation(["common", "trade"])
  const { isConnected } = useAccount()
  const { getAssetWithFallback } = useAssets()

  const { update: updateTradeSettings, ...tradeSettings } = useTradeSettings()

  const {
    general: { isSummaryExpanded },
    swap: {
      single: { swapSlippage },
    },
  } = tradeSettings

  const changeSummaryExpanded = (isSummaryExpanded: boolean) =>
    updateTradeSettings(
      produce(tradeSettings, (draft) => {
        draft.general.isSummaryExpanded = isSummaryExpanded
      }),
    )

  const { data: transactionFee, isLoading: isTransactionFeeLoading } =
    useSwapFee(swap, isConnected && isSummaryExpanded)
  const transactionCosts = transactionFee?.feeEstimate || "0"

  const isBuy = swap.type === TradeType.Buy
  const { isIceSwap, isLoading: isIceSwapLoading } = useIsIceSwap(swap)
  const tradeFeeAsset = isBuy ? sellAsset : buyAsset
  const tradeFee = tradeFeeAsset
    ? scaleHuman(swap.tradeFee, tradeFeeAsset.decimals)
    : "0"

  const [tradeFeeDisplay] = useDisplayAssetPrice(
    tradeFeeAsset?.id ?? "",
    tradeFee,
    { maximumFractionDigits: null },
  )

  const transactionFeeAsset = getAssetWithFallback(
    transactionFee?.feeAssetId ?? "",
  )

  const [transactionCostsDisplay] = useDisplayAssetPrice(
    transactionFee?.feeAssetId ?? "",
    transactionCosts,
    { maximumFractionDigits: null },
  )

  const minSummaryAsset = isBuy ? sellAsset : buyAsset
  const limits = getTradeLimits(swap, swapSlippage)
  const minSummaryValue = isBuy
    ? scaleHuman(limits.amountIn, sellAsset?.decimals ?? 0)
    : scaleHuman(limits.amountOut, buyAsset?.decimals ?? 0)

  const [minSummaryValueDisplay, { isLoading: minSummaryValueDisplayLoading }] =
    useDisplayAssetPrice(minSummaryAsset?.id ?? "", minSummaryValue)

  if (!sellAsset || !buyAsset || !tradeFeeAsset || !minSummaryAsset) {
    return null
  }

  const tradeFeePct = swap.tradeFeePct
  const tradeFeeRange = swap.tradeFeeRange ?? [0, 0]

  const [min, max] = tradeFeeRange
  const [
    ,
    mediumLow = Number.MAX_SAFE_INTEGER,
    mediumHigh = Number.MAX_SAFE_INTEGER,
  ] = getTradeFeeIntervals(min, max)

  return (
    <Summary separated={false}>
      {healthFactor?.isSignificantChange && (
        <>
          <SwapSummaryRow
            label={t("healthFactor")}
            content={
              <HealthFactorChange
                current={healthFactor.current}
                projected={healthFactor.future}
              />
            }
          />
          <SwapSectionSeparator />
        </>
      )}
      <CollapsibleRoot
        open={isSummaryExpanded}
        onOpenChange={changeSummaryExpanded}
      >
        <Stack separated separator={<SwapSectionSeparator />}>
          <TradeLimitSummaryRow
            tradeLimit={swapSlippage}
            priceImpact={swap.priceImpactPct}
            settingsSection="single"
          />
          <CalculatedAmountSummaryRow
            label={
              isBuy
                ? t("trade:market.summary.maxSent")
                : t("trade:market.summary.minReceived")
            }
            tooltip={
              isBuy
                ? isIceSwap || isIceSwapLoading
                  ? t("trade:market.summary.maxSent.intent.tooltip")
                  : t("trade:market.summary.maxSent.tooltip")
                : t("trade:market.summary.minReceived.tooltip")
            }
            amount={t("currency", {
              value: minSummaryValue,
              symbol: minSummaryAsset.symbol,
            })}
            amountDisplay={t("parenthesized", {
              value: minSummaryValueDisplay,
            })}
            isLoading={minSummaryValueDisplayLoading}
            isExpanded={isSummaryExpanded}
            onIsExpandedChange={changeSummaryExpanded}
          />
        </Stack>
        <CollapsibleContent asChild>
          <Stack
            separated
            separator={<SwapSectionSeparator />}
            withLeadingSeparator
            data-testid="trade-summary-details"
          >
            <PriceImpactSummaryRow priceImpact={swap.priceImpactPct} />
            <SwapSummaryRow
              label={t("trade:market.summary.estTradeFees")}
              content={
                <DynamicFee
                  amount={tradeFeeDisplay}
                  value={tradeFeePct}
                  rangeLow={mediumLow}
                  rangeHigh={mediumHigh}
                />
              }
              tooltip={t("trade:market.summary.estTradeFees.tooltip")}
            />
            {isConnected && (
              <SwapSummaryRow
                label={t("trade:market.summary.transactionCosts")}
                loading={isTransactionFeeLoading}
                content={
                  <Flex gap="s" align="center" justify="flex-end">
                    <SummaryRowValue>
                      {t("currency", {
                        value: transactionCosts,
                        symbol: transactionFeeAsset.symbol,
                      })}
                    </SummaryRowValue>
                    <SummaryRowDisplayValue>
                      {t("parenthesized", {
                        value: transactionCostsDisplay,
                      })}
                    </SummaryRowDisplayValue>
                  </Flex>
                }
              />
            )}
            <SwapSummaryRow
              label={t("trade:market.summary.routes.label")}
              content={
                <TradeRoutes
                  swapType={swap.type}
                  totalFeesDisplay={tradeFeeDisplay}
                  routes={swap.swaps}
                  assets={[sellAsset, buyAsset]}
                />
              }
            />
          </Stack>
        </CollapsibleContent>
      </CollapsibleRoot>
    </Summary>
  )
}
