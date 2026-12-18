import {
  HYDRATION_CHAIN_KEY,
  isH160Address,
  USDC_ASSET_ID,
  withTimeout,
} from "@galacticcouncil/utils"
import { useAccount } from "@galacticcouncil/web3-connect"
import { WETH_ID, XcSwapError } from "@galacticcouncil/xc-swap"
import { useMutation, useQuery } from "@tanstack/react-query"
import { minutesToMilliseconds } from "date-fns"
import { TFunction } from "i18next"
import waitFor from "p-wait-for"
import { useTranslation } from "react-i18next"

import { TAssetData } from "@/api/assets"
import { useAccountBalances } from "@/api/balances"
import { useErc20Allowance } from "@/api/evm"
import {
  buildHypercoreDeposit,
  HYPERCORE_DEPOSIT_EMITTER,
  HypercoreDepositParams,
  hypercoreDepositQuoteQuery,
  hypercoreUsdcTokenQuery,
} from "@/api/hypercoreDeposit"
import { PendingApproval } from "@/components/PendingApproval"
import { usePerpsAddress } from "@/modules/perps/PerpsPage.data"
import { AnyTransaction } from "@/modules/transactions/types"
import { useAssets } from "@/providers/assetsProvider"
import { useRpcProvider } from "@/providers/rpcProvider"
import { useTradeSettings } from "@/states/tradeSettings"
import {
  TransactionActions,
  TransactionType,
  TransactionXcSwapMeta,
  useTransactionsStore,
} from "@/states/transactions"
import { getErrorMessage } from "@/utils/errors"
import { scale, scaleHuman } from "@/utils/formatting"

const BUILD_CALL_TIMEOUT_MS = 30_000

/** 1Click's chain id; toasts and history fall back to it as the chain name. */
const HYPERCORE_CHAIN_KEY = "hypercore"
const DESTINATION_NAME = "Hyperliquid"

/**
 * Hydration's USDCs, any of which the deposit sells for WETH: Asset Hub (22),
 * Wormhole (21: what Basejump, and so a withdrawal, brings back) and
 * Snowbridge (1000766).
 */
const DEPOSIT_USDC_IDS = [USDC_ASSET_ID, "21", "1000766"]

/**
 * WETH is deposited as it is. It lets a deposit stopped after its swap be
 * finished: by then the USDC is WETH on Hydration.
 */
const DEPOSIT_ASSET_IDS = [...DEPOSIT_USDC_IDS, String(WETH_ID)]

export type PerpsDepositRoute = {
  /** The asset sold: a USDC, or WETH as it is. */
  readonly usdc: TAssetData | null
  /** Every asset the deposit can take. */
  readonly usdcs: TAssetData[]
  /** HyperCore USDC as 1Click lists it. */
  readonly output: { readonly symbol: string; readonly decimals: number } | null
  /** WETH: what is approved and bridged, and what any leftover stays as. */
  readonly bridged: {
    readonly symbol: string
    readonly decimals: number
  } | null
  /** Transferable Hydration USDC, in human units. */
  readonly balance: string
  /** Hyperliquid account the USDC lands in. */
  readonly recipient: string
  /** Hydration EVM sender, which is also where 1Click refunds on Ethereum. */
  readonly refundTo: string | null
  readonly slippage: number
}

/**
 * Hydration USDC → HyperCore USDC: sold for WETH on Hydration, bridged to
 * Ethereum, then swapped by 1Click into the Hyperliquid account.
 */
export const usePerpsDepositRoute = (
  /** The USDC picked; the one the account holds most of until then. */
  selectedId?: string,
): PerpsDepositRoute => {
  const rpc = useRpcProvider()
  const { account } = useAccount()
  const { getAsset } = useAssets()
  const { getTransferableBalance } = useAccountBalances()
  const recipient = usePerpsAddress()
  const {
    swap: {
      single: { swapSlippage },
    },
  } = useTradeSettings()
  const { data: token } = useQuery(hypercoreUsdcTokenQuery(rpc))

  const usdcs = DEPOSIT_ASSET_IDS.flatMap((id) => getAsset(id) ?? [])
  // Only the USDCs compete for the default: WETH has other decimals, and is
  // there to finish a stopped deposit.
  const largest = usdcs
    .filter((asset) => DEPOSIT_USDC_IDS.includes(asset.id))
    .reduce<TAssetData | null>(
      (best, asset) =>
        !best ||
        getTransferableBalance(asset.id) > getTransferableBalance(best.id)
          ? asset
          : best,
      null,
    )
  const usdc = usdcs.find((asset) => asset.id === selectedId) ?? largest
  const weth = getAsset(WETH_ID)

  return {
    usdc,
    usdcs,
    output: token ? { symbol: token.symbol, decimals: token.decimals } : null,
    bridged: weth ? { symbol: weth.symbol, decimals: weth.decimals } : null,
    balance: usdc
      ? scaleHuman(getTransferableBalance(usdc.id), usdc.decimals)
      : "0",
    recipient,
    refundTo: isH160Address(account?.rawAddress) ? account.rawAddress : null,
    slippage: swapSlippage,
  }
}

/** Null until everything the quote needs is known. */
const getDepositParams = (
  route: PerpsDepositRoute,
  amount: string,
): HypercoreDepositParams | null => {
  const { usdc, recipient, refundTo, slippage } = route
  if (!usdc || !recipient || !refundTo || !amount) return null

  const amountIn = BigInt(scale(amount, usdc.decimals))
  if (amountIn <= 0n) return null

  return {
    emitter: HYPERCORE_DEPOSIT_EMITTER,
    assetIn: Number(usdc.id),
    amountIn,
    recipient,
    refundTo,
    slippage,
  }
}

export const usePerpsDepositQuote = (
  route: PerpsDepositRoute,
  amount: string,
) => {
  const rpc = useRpcProvider()

  return useQuery(
    hypercoreDepositQuoteQuery(rpc, getDepositParams(route, amount)),
  )
}

/** The most actionable of a quote's errors comes first. */
const DEPOSIT_ERROR_PRIORITY: readonly XcSwapError[] = [
  XcSwapError.RailPaused,
  XcSwapError.RailRateLimited,
  XcSwapError.RecipientInvalid,
  XcSwapError.AmountTooLow,
  XcSwapError.RelayFeeExceedsAmount,
  XcSwapError.RelayFeeTooHigh,
  XcSwapError.MinWethNotMet,
  XcSwapError.BelowDeliveryPrice,
  XcSwapError.BelowTrimUnit,
  XcSwapError.QuoteFailed,
]

export const pickPrimaryDepositError = (
  errors: readonly XcSwapError[],
): XcSwapError | null =>
  DEPOSIT_ERROR_PRIORITY.find((error) => errors.includes(error)) ??
  errors[0] ??
  null

export const getDepositErrorMessage = (
  error: XcSwapError,
  t: TFunction<"perps">,
): string => {
  switch (error) {
    case XcSwapError.MinWethNotMet:
      return t("deposit.error.minWethNotMet")
    case XcSwapError.RelayFeeTooHigh:
      return t("deposit.error.relayFeeTooHigh")
    case XcSwapError.RelayFeeExceedsAmount:
      return t("deposit.error.relayFeeExceedsAmount")
    case XcSwapError.BelowDeliveryPrice:
      return t("deposit.error.belowDeliveryPrice")
    case XcSwapError.BelowTrimUnit:
      return t("deposit.error.belowTrimUnit")
    case XcSwapError.RailPaused:
      return t("deposit.error.railPaused")
    case XcSwapError.RailRateLimited:
      return t("deposit.error.railRateLimited")
    case XcSwapError.AmountTooLow:
      return t("deposit.error.amountTooLow")
    case XcSwapError.RecipientInvalid:
      return t("deposit.error.recipientInvalid")
    case XcSwapError.QuoteFailed:
      return t("deposit.error.quoteFailed")
  }
}

/**
 * The swap page's former `useSubmitXcSwap`, pointed at `api/hypercoreDeposit`:
 * a swap to WETH (none when depositing WETH), a WETH approve when needed,
 * then `placeOrder` on the v1 emitter.
 */
export const usePerpsDepositSubmit = (
  route: PerpsDepositRoute,
  actions?: TransactionActions,
) => {
  const { t } = useTranslation(["common", "trade", "perps"])
  const rpc = useRpcProvider()
  const { account } = useAccount()
  const { createTransaction } = useTransactionsStore()
  const getErc20Allowance = useErc20Allowance()

  const submit = useMutation({
    mutationFn: async (amount: string) => {
      const { usdc, output, bridged } = route
      const params = getDepositParams(route, amount)
      const owner = account?.address
      if (!usdc || !output || !bridged || !params || !owner) {
        throw new Error("Deposit is not ready")
      }

      // Fresh estimate, so the firm quote matches the current rail and fees.
      const quote = await rpc.queryClient.fetchQuery(
        hypercoreDepositQuoteQuery(rpc, params),
      )

      const meta: TransactionXcSwapMeta = {
        type: TransactionType.XcSwap,
        srcChainKey: HYDRATION_CHAIN_KEY,
        srcAssetSymbol: usdc.symbol,
        srcAmount: amount,
        srcChainFee: scaleHuman(quote.fee, bridged.decimals),
        srcChainFeeSymbol: bridged.symbol,
        dstChainKey: HYPERCORE_CHAIN_KEY,
        dstChainName: DESTINATION_NAME,
        dstAssetSymbol: output.symbol,
        dstAmount: scaleHuman(quote.amountOut, output.decimals),
        dstAddress: params.recipient,
      }

      // The swap to WETH runs as its own trade on the SDK's route, at the
      // slippage the quote's `wethIn` was sized for.
      const buildSwap = async () =>
        quote.sell
          ? (
              await rpc.sdk.tx
                .trade(quote.sell)
                .withSlippage(route.slippage)
                .withBeneficiary(owner)
                .build()
            ).get()
          : undefined

      let built: Awaited<ReturnType<typeof buildHypercoreDeposit>>
      let swapTx: Awaited<ReturnType<typeof buildSwap>>
      try {
        const results = await withTimeout(
          Promise.all([buildHypercoreDeposit(rpc.sdk, quote), buildSwap()]),
          BUILD_CALL_TIMEOUT_MS,
        )
        built = results[0]
        swapTx = results[1]
      } catch (buildError) {
        const isTimeout =
          buildError instanceof Error && buildError.name === "TimeoutError"
        return createTransaction(
          {
            initialError: isTimeout
              ? t("trade:xc.swap.error.routeTimeoutRetry")
              : getErrorMessage(buildError),
            meta,
            // tx is unused when initialError is set; review modal skips signing.
            tx: {} as AnyTransaction,
          },
          actions,
        )
      }

      const { calls, depositAddress } = built
      const placeOrder = calls[calls.length - 1]
      if (!placeOrder) throw new Error("Failed to build the deposit call")
      const approve = calls.length > 1 ? calls[0] : undefined

      const i18nVars = {
        amount,
        symbol: usdc.symbol,
        dstSymbol: output.symbol,
        dstChain: DESTINATION_NAME,
      }
      const toasts = {
        submitted: t("trade:xc.swap.toast.submitted", i18nVars),
        success: t("trade:xc.swap.toast.success", i18nVars),
      }
      // Tracked through 1Click's status of this address: the deposit has no
      // scan v2 trade.
      const txMeta: TransactionXcSwapMeta = { ...meta, depositAddress }

      const pollOptions = (message: string) => ({
        interval: 1000,
        timeout: { milliseconds: minutesToMilliseconds(3), message },
      })

      const waitForWeth = async () => {
        await waitFor(
          async () => {
            // A failed read is not a verdict: the swap already went through.
            const balance = await rpc.sdk.client.balance
              .getBalance(owner, WETH_ID)
              .catch(() => null)
            return !!balance && balance.transferable >= quote.wethIn
          },
          pollOptions(t("perps:deposit.swap.timeout")),
        )
      }
      const waitForAllowance = async (to: string, from: string) => {
        await waitFor(
          async () => {
            const allowance = await getErc20Allowance(
              to,
              from,
              HYPERCORE_DEPOSIT_EMITTER,
            )
            return allowance >= quote.wethIn
          },
          pollOptions(t("perps:deposit.approve.timeout")),
        )
      }

      if (!swapTx && !approve) {
        return createTransaction(
          { tx: placeOrder, toasts, meta: txMeta },
          actions,
        )
      }

      return createTransaction(
        {
          tx: [
            ...(swapTx
              ? [
                  {
                    tx: swapTx,
                    stepTitle: t("perps:deposit.swap.step"),
                    toasts: {
                      submitted: t("perps:deposit.swap.toast.submitted", {
                        amount,
                        symbol: usdc.symbol,
                      }),
                      success: t("perps:deposit.swap.toast.success", {
                        amount,
                        symbol: usdc.symbol,
                      }),
                    },
                    // The order spends the swap's minimum next.
                    beforeNext: waitForWeth,
                  },
                ]
              : []),
            ...(approve
              ? [
                  {
                    tx: approve,
                    stepTitle: t("perps:deposit.approve.step"),
                    toasts: {
                      submitted: t("perps:deposit.approve.toast.submitted", {
                        symbol: bridged.symbol,
                      }),
                      success: t("perps:deposit.approve.toast.success", {
                        symbol: bridged.symbol,
                      }),
                    },
                    meta: {
                      type: TransactionType.EvmApprove,
                      srcChainKey: HYDRATION_CHAIN_KEY,
                    },
                    pendingComponent: PendingApproval,
                    beforeNext: () =>
                      waitForAllowance(approve.to, approve.from),
                  } as const,
                ]
              : []),
            {
              tx: placeOrder,
              stepTitle: t("perps:deposit.title"),
              toasts,
              meta: txMeta,
            },
          ],
        },
        actions,
      )
    },
  })

  return { deposit: submit.mutate, isPending: submit.isPending }
}
