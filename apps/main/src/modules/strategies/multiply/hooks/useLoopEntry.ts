import {
  useMoneyMarket,
  useReserveSummaries,
} from "@galacticcouncil/money-market/react"
import {
  HOLLAR_ASSET_ID,
  HOLLAR_ASSETS,
  USDC_ASSET_ID,
  USDT_ASSET_ID,
} from "@galacticcouncil/utils"
import { useAccount } from "@galacticcouncil/web3-connect"
import { useMutation, useQuery } from "@tanstack/react-query"
import Big from "big.js"
import { useEffect, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { useLatest } from "react-use"
import { formatUnits } from "viem"

import { useAccountBalances } from "@/api/balances"
import { bestSellWithTxQuery } from "@/api/trade"
import { useAssetSelectModalAssets } from "@/components/AssetSelectModal/AssetSelectModal.utils"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { isSwapInReserve } from "@/modules/money-market/reserves/reserves"
import {
  type MultiplyPair,
  USDC_WH,
  USDT_WH,
} from "@/modules/strategies/multiply/config/pairs"
import { getPayMaxBalance } from "@/modules/strategies/multiply/utils/pay"
import { readAmountOut } from "@/modules/strategies/multiply/utils/swap"
import { type AnyTransaction } from "@/modules/transactions/types"
import { useAssets } from "@/providers/assetsProvider"
import { useRpcProvider } from "@/providers/rpcProvider"
import { useAssetsPrice } from "@/states/displayAsset"
import { useTradeSettings } from "@/states/tradeSettings"
import { useTransactionsStore } from "@/states/transactions"
import { scaleHuman } from "@/utils/formatting"

const STABLE_PAY_ASSET_IDS = [
  USDT_ASSET_ID,
  USDT_WH,
  USDC_ASSET_ID,
  USDC_WH,
  HOLLAR_ASSET_ID,
]

/** A swap into the collateral: `amount` of the pay asset. */
export type LoopSwapSetup = { payAssetId: string; amount: string }

/**
 * Selling `amount` of the pay asset into the pair's collateral, quoted live.
 * Without a pay asset, or with the collateral itself, there is no swap.
 */
export const useLoopSwap = (
  pair: MultiplyPair,
  payAssetId: string | undefined,
  amount: string,
) => {
  const rpc = useRpcProvider()
  const { account } = useAccount()
  const { getAssetWithFallback } = useAssets()
  const { getTransferableBalance } = useAccountBalances()
  const {
    swap: {
      single: { swapSlippage },
    },
  } = useTradeSettings()
  const { collateralAssetId } = pair
  const assetIn = payAssetId ?? collateralAssetId
  const isSwap = assetIn !== collateralAssetId

  const { getAssetPrice } = useAssetsPrice([assetIn])
  const payPrice = getAssetPrice(assetIn)
  const payAsset = getAssetWithFallback(assetIn)
  const collateral = getAssetWithFallback(collateralAssetId)

  const max = getPayMaxBalance({
    spendable: scaleHuman(getTransferableBalance(assetIn), payAsset.decimals),
    payAssetId: assetIn,
    feeAssetId: pair.feeAssetId,
    feeBudget: formatUnits(
      pair.feeBudget,
      getAssetWithFallback(pair.feeAssetId).decimals,
    ),
  })

  const [debouncedAmount, isAmountSynced] = useDebouncedValue(amount)
  const quote = useQuery(
    bestSellWithTxQuery(rpc, {
      assetIn,
      assetOut: collateralAssetId,
      amountIn: isSwap ? debouncedAmount : "0",
      slippage: swapSlippage,
      address: account?.address ?? "",
    }),
  )

  const hasAmount = Big(amount || "0").gt(0)
  const trade = isSwap && isAmountSynced ? quote.data : undefined
  const isTradeLoading =
    isSwap && hasAmount && (!isAmountSynced || quote.isLoading)
  const noRoute =
    isSwap &&
    hasAmount &&
    !isTradeLoading &&
    (quote.isError || !trade?.swap || trade.swap.amountOut <= 0n)

  return {
    payAsset,
    payPriceUsd: payPrice.isValid ? Number(payPrice.price) : 0,
    /** what MAX takes and the amount may reach, in the pay asset */
    max,
    /** what the swap is quoted to buy, before the trade limit */
    quoted: trade?.swap
      ? scaleHuman(trade.swap.amountOut, collateral.decimals)
      : "",
    swap: trade?.swap,
    swapTx: trade?.tx ?? undefined,
    isTradeLoading,
    noRoute,
    /** the swap is quoted, or there is none */
    isReady: !isSwap || (!isTradeLoading && !noRoute && !!trade?.tx),
  }
}

/** What a swap into the collateral may pay with, worth most in USD first. */
export const useLoopPayOptions = (pair: MultiplyPair) => {
  const { tradable, getAsset, getRelatedAToken } = useAssets()
  const { collateralAssetId } = pair

  const options = useMemo(() => {
    if (HOLLAR_ASSETS.includes(collateralAssetId))
      return STABLE_PAY_ASSET_IDS.filter((id) => id !== collateralAssetId)
        .map((id) => getAsset(id))
        .filter((a) => !!a)
    const aTokenId = getRelatedAToken(collateralAssetId)?.id
    return tradable.filter(
      (a) => a.id !== collateralAssetId && a.id !== aTokenId,
    )
  }, [collateralAssetId, getAsset, getRelatedAToken, tradable])

  const { sortedAssets, isLoading } = useAssetSelectModalAssets({
    assets: options,
    search: "",
  })
  return { payOptions: sortedAssets, isLoading }
}

/** Whether the pair's collateral can be bought with a swap. */
export const useIsLoopSwapCapable = (pair: MultiplyPair) => {
  const { market } = useMoneyMarket()
  const { data: summaries } = useReserveSummaries()
  const reserve = summaries?.find(
    (s) => s.underlyingAsset.toLowerCase() === pair.collateral.toLowerCase(),
  )
  return !!reserve && isSwapInReserve(reserve, market)
}

/**
 * Sends a swap into the collateral on its own transaction and, once the
 * wallet's balance shows it, hands `onReceived` what it bought: the router's
 * `amount_out`, or the balance's rise without one, capped at what the wallet
 * may pay into the loop. `sent` is the swap from its submission until then.
 */
export const useLoopSwapSubmit = (
  pair: MultiplyPair,
  onReceived: (amount: string) => void,
) => {
  const { t } = useTranslation(["trade", "common"])
  const createTransaction = useTransactionsStore((s) => s.createTransaction)
  const { getTransferableBalance } = useAccountBalances()
  const { getAssetWithFallback } = useAssets()
  const { collateralAssetId, feeAssetId } = pair
  const collateral = getAssetWithFallback(collateralAssetId)
  const balance = getTransferableBalance(collateralAssetId)
  const onReceivedRef = useLatest(onReceived)

  const [sent, setSent] = useState<LoopSwapSetup | null>(null)
  // the swap landed; the balance before it and the router's report
  const [landed, setLanded] = useState<{
    before: bigint
    amountOut?: bigint
  } | null>(null)

  const mutation = useMutation({
    mutationFn: async ({
      swap,
      tx,
    }: {
      swap: LoopSwapSetup
      tx: AnyTransaction
    }) => {
      const before = getTransferableBalance(collateralAssetId)
      const tOptions = {
        in: t("common:currency", {
          value: swap.amount,
          symbol: getAssetWithFallback(swap.payAssetId).symbol,
        }),
        out: collateral.symbol,
      }
      const result = await createTransaction(
        {
          tx,
          toasts: {
            submitted: t("market.swap.sell.loading", tOptions),
            success: t("market.swap.sell.success", tOptions),
            error: t("market.swap.sell.error", tOptions),
          },
        },
        { resolveOn: "success", onSubmitted: () => setSent(swap) },
      )
      setLanded({ before, amountOut: readAmountOut(result, collateralAssetId) })
    },
    onError: () => setSent(null),
  })

  // the balance streams in a block after the swap lands; the form's max
  // reads it, so the amount waits for it
  useEffect(() => {
    if (!landed || balance === landed.before) return
    const received = scaleHuman(
      (landed.amountOut ?? balance - landed.before).toString(),
      collateral.decimals,
    )
    const max = getPayMaxBalance({
      spendable: scaleHuman(balance, collateral.decimals),
      payAssetId: collateralAssetId,
      feeAssetId,
      feeBudget: formatUnits(
        pair.feeBudget,
        getAssetWithFallback(feeAssetId).decimals,
      ),
    })
    setLanded(null)
    setSent(null)
    onReceivedRef.current(Big(received).gt(max) ? max : received)
  }, [
    landed,
    balance,
    collateral.decimals,
    collateralAssetId,
    feeAssetId,
    pair.feeBudget,
    getAssetWithFallback,
    onReceivedRef,
  ])

  return {
    send: mutation.mutate,
    /** signing, before the swap goes out */
    isSigning: mutation.isPending && !sent,
    sent,
  }
}
