/**
 * Hydration → Hyperliquid (HyperCore) USDC deposits over the xc-swap rail.
 *
 * A copy of xc-swap 0.10's `swap()` and `buildCall()` (trade/swap.ts), which
 * always ask 1Click for FLEX_INPUT. HyperCore only accepts EXACT_INPUT or
 * EXACT_OUTPUT, so this quotes EXACT_INPUT instead.
 *
 * It stays on the v1 rail (IntentEmitter → IntentReceiver → a 1Click deposit
 * address) because intents v2 pays out through the NEAR router, which cannot
 * deliver to HyperCore, and its dispatcher prices no USDC destination.
 *
 * The asset is swapped to WETH first, as its own Hydration trade on the SDK's
 * route, and the order then spends WETH: the emitter's own sale would take the
 * chain's stored default route, which can price below the SDK's quote and
 * revert the order. With WETH in, the bridged amount is exact, so 1Click is
 * quoted for exactly what arrives, and the swap's surplus over its minimum
 * stays with the user as WETH on Hydration.
 */
import type { SdkCtx, sor } from "@galacticcouncil/sdk-next"
import { getAddressFromAssetId } from "@galacticcouncil/utils"
import {
  buildCalls,
  DEFAULT_ONE_CLICK_BASE_URL,
  DEFAULT_QUOTER_URL,
  DEFAULT_RELAY_MARGIN_PCT,
  fetchMaxRelayFee,
  fetchOneClickTokens,
  fetchRailConfig,
  fetchRailState,
  MIN_WETH,
  ONE_CLICK_ORIGIN_ASSET,
  pctToBps,
  trim,
  TRIM_UNIT,
  WETH_ID,
  XcSwapError,
} from "@galacticcouncil/xc-swap"
import { queryOptions } from "@tanstack/react-query"
import { isNumber, isPlainObject, isString } from "remeda"
import { erc20Abi } from "viem"

import type { TProviderContext } from "@/providers/rpcProvider"

/**
 * The v1 IntentEmitter proxy on Hydration EVM. The app's cross-chain swaps
 * moved to intents v2, so `XC_SWAP_CONFIG` no longer carries it.
 */
export const HYPERCORE_DEPOSIT_EMITTER =
  "0x98f1ebc9dcc8ab7ba54d83c98500e9e313f793f2"

/** WETH's ERC-20 precompile on Hydration EVM: what the order spends. */
export const HYPERCORE_DEPOSIT_WETH = getAddressFromAssetId(
  String(WETH_ID),
) as `0x${string}`

/** USDC on Hyperliquid's HyperCore, as 1Click lists it. */
export const HYPERCORE_USDC_ASSET =
  "1cs_v1:hypercore:hip1:0x6d1e7cde53ba9467b783cb7c530ce054"

/**
 * xc-swap's `DEFAULT_DISTRIBUTION_CHANNEL`, which it does not export. It
 * identifies Hydration to 1Click; quotes without it fall outside that channel.
 * The token expires on 2027-06-19.
 */
export const ONE_CLICK_DISTRIBUTION_TOKEN =
  "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCIsImtpZCI6IjIwMjUtMDEtMTItdjEifQ.eyJ2IjoxLCJrZXlfdHlwZSI6ImRpc3RyaWJ1dGlvbl9jaGFubmVsIiwicGFydG5lcl9pZCI6Imh5ZHJhdGlvbiIsImlhdCI6MTc4MTg3MjQzNywiZXhwIjoxODEzNDA4NDM3fQ.JOLeSM9F4PiyCCpT2xsoLm3hsS77hT4JjyNVxw_8PpENkIKsLFtSpTPUH6eN2cmSXtuAGiJ9UV44anBHL76j19uYvTqZaJNTDoRMB0oUd6WNKiaQJQXs2UmjYOOKNNvBlQU-i8H7bw5tN_yf-rzKuuj-VRNU6TcAhNDkhnWnFChFG4UTd-9V4Ktd5stAFX1VdaWDW9ueBQDkF-dcmrjXBlM44G2UTy3HP65XvzIhYpIRv_CusUkBTipk8nHnkdjXtFBuds2okzI875LLRzf8ANx3HBzdjZsuHbHeBLIPwZcueV2KkkfeEoa2bLRnaXS3IfIhY13N666wyeea0HvUvA"

/**
 * Gas kept back from the WETH the order spends, as gas units at the live gas
 * price. EVM accounts pay gas in WETH by default, so the approve and
 * `placeOrder` would otherwise eat into the amount `placeOrder` pulls. About
 * twice the two calls' gas limit; what is not burned stays as leftover.
 */
const GAS_RESERVE_UNITS = 1_200_000n

/** Matches xc-swap's default quote deadline. */
const QUOTE_DEADLINE_MS = 30 * 60 * 1000

export type HypercoreDepositParams = {
  /** IntentEmitter proxy on Hydration EVM. */
  readonly emitter: string
  /** Hydration runtime id of the asset sold. */
  readonly assetIn: number
  /** Smallest unit of the asset sold. */
  readonly amountIn: bigint
  /** Hyperliquid account the USDC lands in. */
  readonly recipient: string
  /** Hydration EVM sender, and where 1Click refunds ETH on Ethereum. */
  readonly refundTo: string
  /** Percent, 1 = 1%. */
  readonly slippage: number
}

/** WETH-valued figures are wei; output figures are HyperCore USDC units. */
export type HypercoreDepositQuote = {
  readonly params: HypercoreDepositParams
  readonly deadline: number
  /** The Hydration swap to WETH that runs first; none when depositing WETH. */
  readonly sell?: sor.Trade
  /** Expected WETH out of that swap. */
  readonly wethOut: bigint
  /** WETH the order spends: the swap's guaranteed minimum, less a gas reserve. */
  readonly wethIn: bigint
  /** Expected WETH the swap leaves on Hydration, above what the order spends. */
  readonly wethLeftover: bigint
  /** What the settlement carries, net of the rail's cost and quantized. */
  readonly bridged: bigint
  /** Floor passed to `placeOrder`. */
  readonly minEthOut: bigint
  /** Relay fee ceiling carried in the forwarding instruction. */
  readonly maxRelayFee: bigint
  /** What 1Click converts: the least that can land. */
  readonly quotedAmount: bigint
  /** Rail cost, quantization dust and the relay fee ceiling. */
  readonly fee: bigint
  readonly feeUsd: number
  readonly feePct: number
  readonly amountOut: bigint
  readonly minAmountOut: bigint
  /** 1Click leg only, seconds. */
  readonly timeEstimate: number
  readonly priceImpactPct: number
  /** Viability issues, reported instead of thrown. */
  readonly errors: XcSwapError[]
}

type OneClickQuote = {
  readonly amountOut: string
  readonly minAmountOut: string
  readonly amountInUsd?: string
  readonly timeEstimate?: number
  readonly depositAddress?: string
}

type QuoteLeg = Pick<HypercoreDepositParams, "recipient" | "refundTo"> & {
  readonly amount: bigint
  readonly slippageBps: number
  readonly deadline: number
  readonly dry: boolean
}

const parseQuote = (
  body: unknown,
): { quote: OneClickQuote; correlationId: string } | null => {
  if (!isPlainObject(body) || !isPlainObject(body.quote)) return null
  const { quote, correlationId } = body
  if (!isString(quote.amountOut) || !isString(quote.minAmountOut)) return null

  return {
    correlationId: isString(correlationId) ? correlationId : "",
    quote: {
      amountOut: quote.amountOut,
      minAmountOut: quote.minAmountOut,
      amountInUsd: isString(quote.amountInUsd) ? quote.amountInUsd : undefined,
      timeEstimate: isNumber(quote.timeEstimate)
        ? quote.timeEstimate
        : undefined,
      depositAddress: isString(quote.depositAddress)
        ? quote.depositAddress
        : undefined,
    },
  }
}

/** The request xc-swap's `getOneClickQuote` sends, but EXACT_INPUT. */
const requestQuote = async ({
  amount,
  recipient,
  refundTo,
  slippageBps,
  deadline,
  dry,
}: QuoteLeg) => {
  const res = await fetch(`${DEFAULT_ONE_CLICK_BASE_URL}/v0/quote`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${ONE_CLICK_DISTRIBUTION_TOKEN}`,
    },
    body: JSON.stringify({
      dry,
      swapType: "EXACT_INPUT",
      slippageTolerance: slippageBps,
      originAsset: ONE_CLICK_ORIGIN_ASSET,
      depositType: "ORIGIN_CHAIN",
      destinationAsset: HYPERCORE_USDC_ASSET,
      amount: amount.toString(),
      referral: "hydration",
      refundTo,
      refundType: "ORIGIN_CHAIN",
      recipient,
      recipientType: "DESTINATION_CHAIN",
      deadline: new Date(deadline).toISOString(),
    }),
  })
  const body: unknown = await res.json().catch(() => null)

  if (!res.ok) {
    const message =
      isPlainObject(body) && isString(body.message) ? body.message : ""
    throw new Error(message || `1Click quote failed (${res.status})`)
  }

  const parsed = parseQuote(body)
  if (!parsed) throw new Error("1Click returned an unexpected quote")

  return parsed
}

/** xc-swap's mapping of 1Click API errors. */
const mapQuoteError = (error: unknown): XcSwapError => {
  const message = (error instanceof Error ? error.message : "").toLowerCase()
  if (message.includes("recipient")) return XcSwapError.RecipientInvalid
  if (message.includes("too low")) return XcSwapError.AmountTooLow
  return XcSwapError.QuoteFailed
}

export const quoteHypercoreDeposit = async (
  sdk: SdkCtx,
  params: HypercoreDepositParams,
): Promise<HypercoreDepositQuote> => {
  const slippageBps = pctToBps(params.slippage)
  const deadline = Date.now() + QUOTE_DEADLINE_MS
  const provider = sdk.client.evm.getProvider()

  const [sell, maxRelayFee, rail, gasPrice] = await Promise.all([
    params.assetIn === WETH_ID
      ? undefined
      : sdk.api.router.getBestSell(params.assetIn, WETH_ID, params.amountIn),
    fetchMaxRelayFee({
      quoterUrl: DEFAULT_QUOTER_URL,
      chain: "ethereum",
      marginBps: pctToBps(DEFAULT_RELAY_MARGIN_PCT),
    }),
    fetchRailConfig(provider, params.emitter).then((config) =>
      fetchRailState(provider, config),
    ),
    provider.getGasPrice(),
  ])

  const wethOut = sell ? sell.amountOut : params.amountIn
  // The swap's minimum, as sdk-next's sell builder sets it (out less the
  // slippage share). The share is rounded up, and so is the slippage in bps,
  // so this is never above what the swap guarantees.
  const guaranteed = sell
    ? wethOut -
      (wethOut * BigInt(Math.ceil(params.slippage * 100)) + 9_999n) / 10_000n
    : params.amountIn
  const gasReserve = gasPrice * GAS_RESERVE_UNITS
  const wethIn = guaranteed > gasReserve ? guaranteed - gasReserve : 0n
  const bridged = wethIn > rail.cost ? trim(wethIn - rail.cost, TRIM_UNIT) : 0n
  // The emitter sells nothing when given WETH, so the bridged amount is exact
  // and is the floor itself.
  const minEthOut = bridged

  // Least that lands: the receiver pays the relayer at most `maxRelayFee`. An
  // EXACT_INPUT deposit short of its quote is refunded whole, so the quote is
  // sized to this floor; unspent relay headroom comes back to `refundTo`.
  const quotedAmount = bridged > maxRelayFee ? bridged - maxRelayFee : 0n

  const errors: XcSwapError[] = []
  if (rail.paused) errors.push(XcSwapError.RailPaused)
  if (wethIn <= rail.cost) {
    errors.push(XcSwapError.BelowDeliveryPrice)
  } else if (bridged === 0n) {
    errors.push(XcSwapError.BelowTrimUnit)
  }
  if (bridged > rail.capacity) errors.push(XcSwapError.RailRateLimited)
  if (maxRelayFee >= bridged || quotedAmount === 0n) {
    errors.push(XcSwapError.RelayFeeExceedsAmount)
  } else if (bridged < 2n * maxRelayFee) {
    errors.push(XcSwapError.RelayFeeTooHigh)
  }
  if (minEthOut < MIN_WETH) errors.push(XcSwapError.MinWethNotMet)

  // Priced at the floor itself, so a too-low amount shows in the estimate.
  let quote: OneClickQuote | undefined
  if (quotedAmount > 0n) {
    try {
      const res = await requestQuote({
        amount: quotedAmount,
        recipient: params.recipient,
        refundTo: params.refundTo,
        slippageBps,
        deadline,
        dry: true,
      })
      quote = res.quote
    } catch (error) {
      errors.push(mapQuoteError(error))
    }
  }

  // The WETH left on Hydration is the user's, so it is not part of the fee.
  const fee = wethIn > quotedAmount ? wethIn - quotedAmount : 0n
  const feeUsd =
    quote?.amountInUsd && quotedAmount > 0n
      ? (parseFloat(quote.amountInUsd) * Number(fee)) / Number(quotedAmount)
      : 0

  return {
    params,
    deadline,
    sell,
    wethOut,
    wethIn,
    wethLeftover: wethOut - wethIn,
    bridged,
    minEthOut,
    maxRelayFee,
    quotedAmount,
    fee,
    feeUsd,
    feePct: wethOut > 0n ? Number((fee * 10_000n) / wethOut) / 100 : 0,
    amountOut: quote ? BigInt(quote.amountOut) : 0n,
    minAmountOut: quote ? BigInt(quote.minAmountOut) : 0n,
    timeEstimate: quote?.timeEstimate ?? 0,
    priceImpactPct: sell?.priceImpactPct ?? 0,
    errors,
  }
}

/**
 * Firm quote and the Hydration EVM calls, from the estimate the user saw.
 *
 * - Reuses its floor and fee ceiling, so `placeOrder` encodes what was quoted
 */
export const buildHypercoreDeposit = async (
  sdk: SdkCtx,
  quote: HypercoreDepositQuote,
) => {
  const { params } = quote
  if (quote.errors.length) {
    throw new Error(
      `Cannot build a non-viable deposit: ${quote.errors.join(", ")}`,
    )
  }

  const { quote: firm, correlationId } = await requestQuote({
    amount: quote.quotedAmount,
    recipient: params.recipient,
    refundTo: params.refundTo,
    slippageBps: pctToBps(params.slippage),
    deadline: quote.deadline,
    dry: false,
  })
  const depositAddress = firm.depositAddress
  if (!depositAddress) {
    throw new Error("1Click did not return a deposit address")
  }

  // The order always spends WETH: the swap to it runs first, on its own.
  const allowance = await sdk.client.evm.getProvider().readContract({
    abi: erc20Abi,
    address: HYPERCORE_DEPOSIT_WETH,
    functionName: "allowance",
    args: [params.refundTo as `0x${string}`, params.emitter as `0x${string}`],
  })

  const calls = buildCalls({
    from: params.refundTo,
    assetInAddress: HYPERCORE_DEPOSIT_WETH,
    emitter: params.emitter,
    assetIn: WETH_ID,
    amountIn: quote.wethIn,
    minEthOut: quote.minEthOut,
    depositAddress,
    maxRelayFee: quote.maxRelayFee,
    approved: allowance >= quote.wethIn,
  })

  return { calls, depositAddress, correlationId }
}

export const hypercoreDepositQuoteQuery = (
  { sdk }: TProviderContext,
  params: HypercoreDepositParams | null,
) =>
  queryOptions({
    queryKey: [
      "hypercoreDeposit",
      "quote",
      params?.assetIn,
      params?.amountIn.toString(),
      params?.recipient,
      params?.refundTo,
      params?.slippage,
    ],
    queryFn: () => {
      if (!params) throw new Error("Deposit params are required")
      return quoteHypercoreDeposit(sdk, params)
    },
    enabled: !!params,
    retry: false,
  })

/** HyperCore USDC as 1Click lists it, for its decimals and symbol. */
export const hypercoreUsdcTokenQuery = ({ isReady }: TProviderContext) =>
  queryOptions({
    queryKey: ["hypercoreDeposit", "token", HYPERCORE_USDC_ASSET],
    queryFn: async () => {
      const tokens = await fetchOneClickTokens()
      return tokens.find((t) => t.assetId === HYPERCORE_USDC_ASSET) ?? null
    },
    enabled: isReady,
    staleTime: Infinity,
    retry: false,
  })

/**
 * 1Click's execution status for a deposit address: `PENDING_DEPOSIT` until the
 * relayed ETH lands, then `PROCESSING` and a final `SUCCESS`, `REFUNDED` or
 * `FAILED`. Null while 1Click does not know the address yet.
 */
export const hypercoreDepositStatusQuery = (depositAddress: string) =>
  queryOptions({
    queryKey: ["hypercoreDeposit", "status", depositAddress],
    queryFn: async (): Promise<string | null> => {
      const url = new URL(`${DEFAULT_ONE_CLICK_BASE_URL}/v0/status`)
      url.searchParams.set("depositAddress", depositAddress)

      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${ONE_CLICK_DISTRIBUTION_TOKEN}` },
      })
      if (res.status === 404) return null
      if (!res.ok) throw new Error(`1Click status failed (${res.status})`)

      const body: unknown = await res.json()
      return isPlainObject(body) && isString(body.status) ? body.status : null
    },
    retry: false,
  })

/** 1Click quotes past their deadline; the rest is slack for a late refund to show. */
const NO_DEPOSIT_AFTER_MINUTES = QUOTE_DEADLINE_MS / 60_000 + 30

/**
 * The deposit toast's outcome; null while the deposit is in flight. A refund
 * returns the ETH to `refundTo` on Ethereum, so nothing reached Hyperliquid.
 * A deposit 1Click still hasn't seen after the quote's deadline never relayed.
 */
export const resolveHypercoreDeposit = (
  status: string | null,
  ageMinutes: number,
): "success" | "warning" | "error" | null => {
  switch (status) {
    case "SUCCESS":
      return "success"
    case "REFUNDED":
      return "warning"
    case "FAILED":
      return "error"
    case "KNOWN_DEPOSIT_TX":
    case "INCOMPLETE_DEPOSIT":
    case "PROCESSING":
      return null
    default:
      return ageMinutes >= NO_DEPOSIT_AFTER_MINUTES ? "error" : null
  }
}

/** The NEAR Intents explorer's page for a 1Click deposit address. */
export const getHypercoreDepositLink = (depositAddress: string) =>
  `https://explorer.near-intents.org/transactions/${depositAddress}`
