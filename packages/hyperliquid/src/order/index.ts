import {
  ApiRequestError,
  OrderParameters,
  OrderResponse,
} from "@nktkas/hyperliquid/api/exchange"
import { AbstractWallet } from "@nktkas/hyperliquid/signing"
import {
  formatPrice,
  formatSize,
  SymbolConverter,
} from "@nktkas/hyperliquid/utils"
import { formatUnits, parseUnits } from "viem"

import { getExchangeClient, getTransport } from "@/client"
import { DEFAULT_MARKET_SLIPPAGE_PCT, MAX_BUILDER_FEE_PERP } from "@/config"

/** Spot symbols are pairs (`HYPE/USDC`); perp symbols are bare (`HYPE`). */
export const isSpotSymbol = (symbol: string) => symbol.includes("/")

export type BuilderConfig = {
  address: string
  /** Fee in tenths of a basis point. */
  fee: number
}

/** `FrontendMarket` is how a UI submits a market order without pricing slippage itself. */
export type OrderTif = "Gtc" | "Ioc" | "Alo" | "FrontendMarket"

export type PlaceOrderParams = {
  symbol: string
  isBuy: boolean
  /** Size in base units, e.g. "0.01" for BTC. */
  size: string
  /**
   * Limit price. For `FrontendMarket` orders it is the reference (mark)
   * price, and the limit actually sent sits `slippage` percent beyond it.
   */
  price: string
  tif?: OrderTif
  reduceOnly?: boolean
  /** Worst acceptable market-order price, as a percent from `price`. */
  slippage?: number
  /** Take-profit trigger price, sent as a reduce-only child of this order. */
  tp?: string
  /** Stop-loss trigger price, sent as a reduce-only child of this order. */
  sl?: string
}

export type TpslLeg = {
  triggerPx: string
  /** Limit price once triggered. Without it the leg executes at market. */
  limitPx?: string
}

export type PlaceTpslParams = {
  symbol: string
  /** Side of the position being protected; the TP/SL orders take the other side. */
  isLong: boolean
  /** Size in base units. For `scope: "position"` pass the whole position, `abs(szi)`. */
  size: string
  tp?: TpslLeg
  sl?: TpslLeg
  /**
   * `position` follows the position as it grows or shrinks; `partial` closes
   * a fixed size.
   */
  scope: "position" | "partial"
}

type OrderWire = OrderParameters["orders"][number]

export type OrderStatus = OrderResponse["response"]["data"]["statuses"][number]

/**
 * `order` throws when any status in a batch is an error, even if others
 * filled. Grouped orders (parent plus TP/SL) report one status per order in
 * the order they were sent, so callers read them here to tell a filled
 * parent with a rejected child from an order that failed outright.
 */
export const getOrderStatuses = (error: unknown): OrderStatus[] | undefined => {
  if (!(error instanceof ApiRequestError)) return undefined

  const statuses = (error.response as Partial<OrderResponse> | undefined)
    ?.response?.data?.statuses

  return Array.isArray(statuses) ? statuses : undefined
}

export type OrderClient = Awaited<ReturnType<typeof createOrderClient>>

const converters = new Map<boolean, Promise<SymbolConverter>>()

/**
 * Symbol tables are loaded once per network and shared by every order client.
 * Building one costs two info requests, and the universe changes rarely.
 */
export const getSymbolConverter = (isTestnet: boolean) => {
  const cached = converters.get(isTestnet)

  if (cached) return cached

  const converter = SymbolConverter.create({
    transport: getTransport(isTestnet),
  })
  converters.set(isTestnet, converter)
  // A failed load is not kept, so the next call retries.
  converter.catch(() => converters.delete(isTestnet))

  return converter
}

const PRICE_DECIMALS = 18
const BPS = 10_000n

/**
 * Hyperliquid has no true market order: a "market" order is an IoC limit
 * order, and whatever the book cannot fill inside the limit is cancelled. So
 * the limit is set `slippage` percent beyond the reference price — above it
 * for a buy, below it for a sell. Fills still happen at the book's prices;
 * the limit only bounds a thin or moving book.
 */
export const marketLimitPrice = (
  price: string,
  isBuy: boolean,
  slippage: number,
) => {
  const bps = BigInt(Math.round(slippage * 100))
  const factor = isBuy ? BPS + bps : BPS - bps
  const limit = (parseUnits(price, PRICE_DECIMALS) * factor) / BPS

  return formatUnits(limit, PRICE_DECIMALS)
}

/**
 * Market trigger orders still need a limit price. Hyperliquid's own frontend
 * puts it 10% beyond the trigger, so a triggered TP/SL fills in all but the
 * most extreme moves.
 */
const TRIGGER_MARKET_SLIPPAGE_PCT = 10

/**
 * Wraps the exchange client so every order action carries our builder code.
 * Orders without it fill normally and simply earn nothing, and neither the SDK
 * nor the API warns about it — so this is the only place allowed to build
 * order actions.
 */
export const createOrderClient = async (
  isTestnet: boolean,
  wallet: AbstractWallet,
  builder: BuilderConfig,
) => {
  // The perp cap (0.1%) is the stricter of the two, so a fee that clears it is
  // valid on spot too. Note Hyperliquid only charges builder fees on the sell
  // side of spot — buys carry the field but earn nothing.
  if (builder.fee > MAX_BUILDER_FEE_PERP) {
    throw new Error(
      `Builder fee ${builder.fee} exceeds the perp cap of ${MAX_BUILDER_FEE_PERP}`,
    )
  }

  const exchange = getExchangeClient(isTestnet, wallet)
  const symbols = await getSymbolConverter(isTestnet)

  const lookup = (symbol: string) => {
    const assetId = symbols.getAssetId(symbol)
    const szDecimals = symbols.getSzDecimals(symbol)

    return assetId === undefined || szDecimals === undefined
      ? undefined
      : { assetId, szDecimals }
  }

  const resolve = async (symbol: string) => {
    const known = lookup(symbol)

    if (known) return known

    // A symbol missing from the table may have listed since it was loaded.
    await symbols.reload()
    const listed = lookup(symbol)

    if (!listed) throw new Error(`Unknown Hyperliquid symbol: ${symbol}`)

    return listed
  }

  const sendOrders = (
    orders: OrderWire[],
    grouping: "na" | "normalTpsl" | "positionTpsl",
  ) =>
    exchange.order({
      orders,
      grouping,
      builder: { b: builder.address as `0x${string}`, f: builder.fee },
    })

  /** A reduce-only trigger order on the side that closes the position. */
  const triggerOrder = (
    symbol: string,
    asset: { assetId: number; szDecimals: number },
    isBuy: boolean,
    size: string,
    tpsl: "tp" | "sl",
    { triggerPx, limitPx }: TpslLeg,
  ): OrderWire => {
    const market = isSpotSymbol(symbol) ? "spot" : "perp"
    const isMarket = limitPx === undefined

    return {
      a: asset.assetId,
      b: isBuy,
      p: formatPrice(
        isMarket
          ? marketLimitPrice(triggerPx, isBuy, TRIGGER_MARKET_SLIPPAGE_PCT)
          : limitPx,
        asset.szDecimals,
        market,
      ),
      s: formatSize(size, asset.szDecimals),
      r: true,
      t: {
        trigger: {
          isMarket,
          triggerPx: formatPrice(triggerPx, asset.szDecimals, market),
          tpsl,
        },
      },
    }
  }

  return {
    /**
     * With `tp` or `sl` set, the order goes out as a `normalTpsl` group:
     * parent first, then TP, then SL. The children only activate once the
     * parent fills.
     */
    placeOrder: async ({
      symbol,
      isBuy,
      size,
      price,
      tif = "Gtc",
      reduceOnly = false,
      slippage = DEFAULT_MARKET_SLIPPAGE_PCT,
      tp,
      sl,
    }: PlaceOrderParams) => {
      const asset = await resolve(symbol)
      const limitPx =
        tif === "FrontendMarket"
          ? marketLimitPrice(price, isBuy, slippage)
          : price

      const orders: OrderWire[] = [
        {
          a: asset.assetId,
          b: isBuy,
          p: formatPrice(
            limitPx,
            asset.szDecimals,
            isSpotSymbol(symbol) ? "spot" : "perp",
          ),
          s: formatSize(size, asset.szDecimals),
          r: reduceOnly,
          t: { limit: { tif } },
        },
      ]

      if (tp) {
        orders.push(
          triggerOrder(symbol, asset, !isBuy, size, "tp", { triggerPx: tp }),
        )
      }
      if (sl) {
        orders.push(
          triggerOrder(symbol, asset, !isBuy, size, "sl", { triggerPx: sl }),
        )
      }

      return sendOrders(orders, tp || sl ? "normalTpsl" : "na")
    },

    /** TP/SL on an open position, as reduce-only triggers on the closing side. */
    placeTpsl: async ({
      symbol,
      isLong,
      size,
      tp,
      sl,
      scope,
    }: PlaceTpslParams) => {
      const asset = await resolve(symbol)
      const orders: OrderWire[] = []

      if (tp) orders.push(triggerOrder(symbol, asset, !isLong, size, "tp", tp))
      if (sl) orders.push(triggerOrder(symbol, asset, !isLong, size, "sl", sl))

      if (!orders.length) throw new Error("A TP or SL price is required")

      return sendOrders(orders, scope === "position" ? "positionTpsl" : "na")
    },

    /**
     * Leverage is per asset and persists on the account until changed. The
     * same action sets the margin mode, so pass the current mode to keep it.
     */
    setLeverage: async (symbol: string, leverage: number, isCross: boolean) =>
      exchange.updateLeverage({
        asset: (await resolve(symbol)).assetId,
        isCross,
        leverage,
      }),

    /** Moves USD into (positive) or out of (negative) an isolated position. */
    updateIsolatedMargin: async (symbol: string, amountUsd: number) =>
      exchange.updateIsolatedMargin({
        asset: (await resolve(symbol)).assetId,
        isBuy: true,
        ntli: Math.round(amountUsd * 1e6),
      }),

    cancelOrder: async (symbol: string, orderId: number) =>
      exchange.cancel({
        cancels: [{ a: (await resolve(symbol)).assetId, o: orderId }],
      }),
  }
}
