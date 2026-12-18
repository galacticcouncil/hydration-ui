import { isHyperliquidRejection } from "@galacticcouncil/hyperliquid/client"
import {
  ACTIVATION_FEE_USDC,
  USDC_SPOT_TOKEN,
} from "@galacticcouncil/hyperliquid/config"
import {
  useSpotSend,
  useUsdClassTransfer,
} from "@galacticcouncil/hyperliquid/hooks"
import { isEthereumSigner, useWallet } from "@galacticcouncil/web3-connect"
import { useIsMutating, useMutation, useQuery } from "@tanstack/react-query"
import Big from "big.js"
import { useTranslation } from "react-i18next"

import { getHypercoreDepositLink } from "@/api/hypercoreDeposit"
import {
  ETHEREUM_USDC_DECIMALS,
  HYPERCORE_USDC_DECIMALS,
  HypercoreWithdrawParams,
  hypercoreWithdrawQuoteQuery,
  requestHypercoreWithdraw,
} from "@/api/hypercoreWithdraw"
import { HYPERLIQUID } from "@/config/hyperliquid"
import {
  useIsUnifiedMargin,
  usePerpsAccount,
  usePerpsAddress,
  useSpotBalances,
} from "@/modules/perps/PerpsPage.data"
import {
  PerpsWithdrawal,
  usePerpsWithdrawStore,
} from "@/modules/perps/store/usePerpsWithdrawStore"
import { useToasts } from "@/states/toasts"
import { useTradeSettings } from "@/states/tradeSettings"
import { scale, scaleHuman } from "@/utils/formatting"

/** Ethereum USDC's precision: anything finer than this never arrives. */
const USDC_DECIMALS = 6

/**
 * Share of perps `withdrawable` kept back while positions are open: it moves
 * with the mark price, so a perps → spot transfer of all of it can be refused.
 */
const OPEN_POSITIONS_BUFFER = 0.01

export const USDC_FORMAT = { symbol: "USDC" }

/**
 * What can leave: spot plus perps USDC, less the activation fee HyperCore
 * charges for the first send to 1Click's fresh deposit address.
 */
export const getWithdrawableUsdc = (spot: string, perps: string): string => {
  const total = Big(spot).plus(perps).minus(ACTIVATION_FEE_USDC)

  return total.gt(0)
    ? total.round(USDC_DECIMALS, Big.roundDown).toString()
    : "0"
}

/** Perps USDC to move to spot first, so spot covers the amount and the activation fee. */
export const getSpotShortfall = (amount: string, spot: string): string => {
  const shortfall = Big(amount).plus(ACTIVATION_FEE_USDC).minus(spot)

  return shortfall.gt(0)
    ? shortfall.round(USDC_DECIMALS, Big.roundUp).toString()
    : "0"
}

/** The amount as sent, cut to what Ethereum USDC can carry. */
export const toWithdrawAmount = (amount: string) =>
  Big(amount).round(USDC_DECIMALS, Big.roundDown).toString()

export type PerpsWithdrawRoute = {
  /** The user's EVM address, on HyperCore and on Ethereum alike. */
  readonly address: string
  /** Spot USDC not held by open orders. */
  readonly spot: string
  /** Perps USDC not backing positions. */
  readonly perps: string
  readonly available: string
  readonly slippage: number
}

export const usePerpsWithdrawRoute = (): PerpsWithdrawRoute => {
  const address = usePerpsAddress()
  const { data: account } = usePerpsAccount()
  const { balances } = useSpotBalances()
  const isUnified = useIsUnifiedMargin()
  const {
    swap: {
      single: { swapSlippage },
    },
  } = useTradeSettings()

  const usdc = balances.find((balance) => balance.coin === "USDC")
  const spot = usdc ? Big(usdc.total).minus(usdc.hold).toString() : "0"
  const withdrawable = Big(account?.withdrawable ?? "0")
  const hasPositions = !!account?.assetPositions.length
  // A unified account's perps collateral is its spot USDC: nothing to add.
  const perps = isUnified
    ? "0"
    : (hasPositions
        ? withdrawable.times(1 - OPEN_POSITIONS_BUFFER)
        : withdrawable
      )
        .round(USDC_DECIMALS, Big.roundDown)
        .toString()

  return {
    address,
    spot,
    perps,
    available: getWithdrawableUsdc(spot, perps),
    slippage: swapSlippage,
  }
}

/** Null until everything the quote needs is known. */
const getWithdrawParams = (
  route: PerpsWithdrawRoute,
  amount: string,
): HypercoreWithdrawParams | null => {
  if (!route.address || !amount) return null

  const amountIn = BigInt(
    scale(toWithdrawAmount(amount), HYPERCORE_USDC_DECIMALS),
  )
  if (amountIn <= 0n) return null

  return { amountIn, address: route.address, slippage: route.slippage }
}

/** Refreshed so the figures shown stay close to the firm quote taken at submit. */
const QUOTE_REFRESH_MS = 30_000

export const usePerpsWithdrawQuote = (
  route: PerpsWithdrawRoute,
  amount: string,
) =>
  useQuery({
    ...hypercoreWithdrawQuoteQuery(getWithdrawParams(route, amount)),
    refetchInterval: QUOTE_REFRESH_MS,
  })

/** The firm quote at submit came in under the minimum the user was shown. */
export class WithdrawQuoteChangedError extends Error {
  constructor() {
    super("The firm quote is below the minimum shown")
  }
}

const withdrawMutationKey = (address: string) => [
  "perps",
  "withdraw",
  address.toLowerCase(),
]

/** A withdrawal still waiting on the wallet, even one started before a remount. */
export const useIsWithdrawing = (address: string) =>
  useIsMutating({ mutationKey: withdrawMutationKey(address) }) > 0

export type PerpsWithdrawInput = {
  readonly amount: string
  /** The shown quote's minimum, Ethereum USDC units: the firm quote may not go under it. */
  readonly minAmountOut: bigint
}

/**
 * Firm quote, then up to two main-wallet signatures on HyperCore: a perps →
 * spot transfer when spot USDC falls short, and the spot send to 1Click.
 */
export const usePerpsWithdrawSubmit = (route: PerpsWithdrawRoute) => {
  const { t } = useTranslation("perps")
  const wallet = useWallet()
  const { pending, edit } = useToasts()
  const setWithdrawal = usePerpsWithdrawStore((state) => state.set)
  const classTransfer = useUsdClassTransfer({
    isTestnet: HYPERLIQUID.isTestnet,
  })
  const spotSend = useSpotSend({ isTestnet: HYPERLIQUID.isTestnet })

  return useMutation({
    mutationKey: withdrawMutationKey(route.address),
    mutationFn: async ({
      amount: input,
      minAmountOut,
    }: PerpsWithdrawInput): Promise<PerpsWithdrawal> => {
      const signer = wallet?.signer
      if (!isEthereumSigner(signer)) {
        throw new Error("An EVM-compatible account is required")
      }

      const amount = toWithdrawAmount(input)
      const params = getWithdrawParams(route, amount)
      if (!params) throw new Error("Withdrawal is not ready")

      const firm = await requestHypercoreWithdraw(params)
      // Nothing has moved yet: refuse rather than sign a worse quote.
      if (firm.minAmountOut < minAmountOut) {
        throw new WithdrawQuoteChangedError()
      }

      const withdrawal: PerpsWithdrawal = {
        depositAddress: firm.depositAddress,
        amount,
        amountOut: scaleHuman(firm.amountOut, ETHEREUM_USDC_DECIMALS),
      }
      const shortfall = getSpotShortfall(amount, route.spot)

      if (Big(shortfall).gt(0)) {
        await classTransfer.mutateAsync({
          address: signer.address,
          provider: signer.provider,
          amount: shortfall,
          toPerp: false,
        })
      }

      try {
        await spotSend.mutateAsync({
          address: signer.address,
          provider: signer.provider,
          destination: firm.depositAddress,
          token: USDC_SPOT_TOKEN,
          amount,
        })
      } catch (error) {
        if (isHyperliquidRejection(error)) throw error
        // No answer is not a refusal: the send may have landed, so follow
        // the address rather than invite a second withdrawal.
      }

      return withdrawal
    },
    onMutate: ({ amount }) => ({
      toastId: pending({
        title: t("toast.withdraw.pending", {
          value: toWithdrawAmount(amount),
          ...USDC_FORMAT,
        }),
      }),
    }),
    onSuccess: (withdrawal, _, context) => {
      setWithdrawal(route.address, withdrawal)
      edit(context.toastId, {
        variant: "success",
        title: t("toast.withdraw.success", {
          value: withdrawal.amount,
          ...USDC_FORMAT,
        }),
        link: getHypercoreDepositLink(withdrawal.depositAddress),
      })
    },
    onError: (error, _, context) => {
      if (!context) return
      edit(context.toastId, {
        variant: "error",
        title:
          error instanceof WithdrawQuoteChangedError
            ? t("withdraw.error.quoteChanged")
            : t("toast.withdraw.error", { error: error.message }),
      })
    },
  })
}
