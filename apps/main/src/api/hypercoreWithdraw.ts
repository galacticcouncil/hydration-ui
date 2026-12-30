/**
 * Hyperliquid (HyperCore) USDC → Ethereum USDC through 1Click, the first leg
 * of a withdrawal to Hydration. The user sends HyperCore USDC to the quote's
 * deposit address; 1Click pays USDC on Ethereum to the same EVM address,
 * which then bridges it to Hydration itself (Basejump: an Ethereum signature).
 *
 * HyperCore only accepts EXACT_INPUT or EXACT_OUTPUT. EXACT_INPUT suits a
 * withdrawal: the user sends exactly what was quoted.
 */
import { DEFAULT_ONE_CLICK_BASE_URL } from "@galacticcouncil/xc-swap"
import { queryOptions } from "@tanstack/react-query"
import { isNumber, isPlainObject, isString } from "remeda"

import {
  HYPERCORE_USDC_ASSET,
  ONE_CLICK_DISTRIBUTION_TOKEN,
} from "@/api/hypercoreDeposit"

/** USDC on Ethereum, as 1Click lists it. */
export const ETHEREUM_USDC_ASSET =
  "nep141:eth-0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48.omft.near"

/** 1Click lists HyperCore USDC (hip1) with 8 decimals and Ethereum USDC with 6. */
export const HYPERCORE_USDC_DECIMALS = 8
export const ETHEREUM_USDC_DECIMALS = 6

/** Matches the deposit's quote deadline. */
const QUOTE_DEADLINE_MS = 30 * 60 * 1000

export type HypercoreWithdrawParams = {
  /** HyperCore USDC, in its 8-decimal units. */
  readonly amountIn: bigint
  /** The user's EVM address: sender on HyperCore, recipient on Ethereum. */
  readonly address: string
  /** Percent, 1 = 1%. */
  readonly slippage: number
}

export type HypercoreWithdrawError = "amountTooLow" | "quoteFailed"

/** Output figures are Ethereum USDC units. */
export type HypercoreWithdrawQuote = {
  readonly amountOut: bigint
  readonly minAmountOut: bigint
  /** Seconds. */
  readonly timeEstimate: number
  /** Only on a firm quote. */
  readonly depositAddress?: string
}

const requestQuote = async (
  { amountIn, address, slippage }: HypercoreWithdrawParams,
  dry: boolean,
): Promise<HypercoreWithdrawQuote> => {
  const res = await fetch(`${DEFAULT_ONE_CLICK_BASE_URL}/v0/quote`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${ONE_CLICK_DISTRIBUTION_TOKEN}`,
    },
    body: JSON.stringify({
      dry,
      swapType: "EXACT_INPUT",
      slippageTolerance: Math.round(slippage * 100),
      originAsset: HYPERCORE_USDC_ASSET,
      depositType: "ORIGIN_CHAIN",
      destinationAsset: ETHEREUM_USDC_ASSET,
      amount: amountIn.toString(),
      referral: "hydration",
      // A refund goes back to the sender's HyperCore account.
      refundTo: address,
      refundType: "ORIGIN_CHAIN",
      recipient: address,
      recipientType: "DESTINATION_CHAIN",
      deadline: new Date(Date.now() + QUOTE_DEADLINE_MS).toISOString(),
    }),
  })
  const body: unknown = await res.json().catch(() => null)

  if (!res.ok) {
    const message =
      isPlainObject(body) && isString(body.message) ? body.message : ""
    throw new Error(message || `1Click quote failed (${res.status})`)
  }

  const quote = isPlainObject(body) ? body.quote : undefined
  if (
    !isPlainObject(quote) ||
    !isString(quote.amountOut) ||
    !isString(quote.minAmountOut)
  ) {
    throw new Error("1Click returned an unexpected quote")
  }

  return {
    amountOut: BigInt(quote.amountOut),
    minAmountOut: BigInt(quote.minAmountOut),
    timeEstimate: isNumber(quote.timeEstimate) ? quote.timeEstimate : 0,
    depositAddress: isString(quote.depositAddress)
      ? quote.depositAddress
      : undefined,
  }
}

/** 1Click answers an amount under its route minimum with "Amount is too low". */
export const getHypercoreWithdrawError = (
  error: unknown,
): HypercoreWithdrawError =>
  error instanceof Error && error.message.toLowerCase().includes("too low")
    ? "amountTooLow"
    : "quoteFailed"

export const HYPERCORE_WITHDRAW_QUOTE_KEY = ["hypercoreWithdraw", "quote"]

export const hypercoreWithdrawQuoteQuery = (
  params: HypercoreWithdrawParams | null,
) =>
  queryOptions({
    queryKey: [
      ...HYPERCORE_WITHDRAW_QUOTE_KEY,
      params?.amountIn.toString(),
      params?.address,
      params?.slippage,
    ],
    queryFn: () => {
      if (!params) throw new Error("Withdraw params are required")
      return requestQuote(params, true)
    },
    enabled: !!params,
    retry: false,
  })

/** A firm quote: its deposit address is where the USDC goes on HyperCore. */
export const requestHypercoreWithdraw = async (
  params: HypercoreWithdrawParams,
) => {
  const quote = await requestQuote(params, false)
  if (!quote.depositAddress) {
    throw new Error("1Click did not return a deposit address")
  }

  return { ...quote, depositAddress: quote.depositAddress }
}
