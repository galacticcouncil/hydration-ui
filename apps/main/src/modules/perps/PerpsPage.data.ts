import {
  activeAssetDataQuery,
  ActiveAssetDataResponse,
  clearinghouseStateQuery,
  ClearinghouseStateResponse,
  FrontendOpenOrdersResponse,
  historicalOrdersQuery,
  hyperliquidQueryKeys,
  maxBuilderFeeQuery,
  metaAndAssetCtxsQuery,
  MetaAndAssetCtxsResponse,
  openOrdersQuery,
  spotClearinghouseStateQuery,
  SpotClearinghouseStateResponse,
  spotMetaAndAssetCtxsQuery,
  SpotMetaAndAssetCtxsResponse,
  userAbstractionQuery,
  userFeesQuery,
  userRoleQuery,
} from "@galacticcouncil/hyperliquid/queries"
import {
  ActiveAssetDataEvent,
  AssetCtxsEvent,
  ClearinghouseStateEvent,
  OpenOrdersEvent,
  SpotAssetCtxsEvent,
  SpotStateEvent,
} from "@galacticcouncil/hyperliquid/subscriptions"
import { isEthereumSigner, useWallet } from "@galacticcouncil/web3-connect"
import { useQuery } from "@tanstack/react-query"
import { useMemo } from "react"

import { HYPERLIQUID } from "@/config/hyperliquid"
import { usePerpsStream } from "@/modules/perps/PerpsPage.stream"
import {
  freeSpotBalance,
  heldSpotBalance,
} from "@/modules/perps/utils/formulas"
import {
  getOrderStatusKind,
  getOrderTrigger,
  isMarketOrderType,
  OrderStatusKind,
  OrderTrigger,
} from "@/modules/perps/utils/orders"
import {
  getPositionTpsl,
  PositionTrigger,
} from "@/modules/perps/utils/positionTpsl"

export type MarketType = "perp" | "spot"

export type PerpsMarket = {
  type: MarketType
  /** Display and order symbol — `BTC` for perps, `HYPE/USDC` for spot. */
  symbol: string
  /**
   * Wire name used by candle/book endpoints. Same as `symbol` for perps, but
   * spot pairs must be addressed as `@107` — the friendly name 500s.
   */
  wire: string
  maxLeverage: number
  /** Cross margin isn't allowed (`noCross` / `strictIsolated`); always false on spot. */
  isIsolatedOnly: boolean
  /** `strictIsolated`: margin can't be removed from a position; always false on spot. */
  isStrictIsolated: boolean
  /** Size decimals of the base asset; order sizes are floored to these. */
  szDecimals: number
  markPx: string
  /** Mid of the best bid and ask; the mark when there is no book. */
  midPx: string
  funding: string
  openInterest: string
  dayNtlVlm: string
  prevDayPx: string
}

/**
 * Hyperliquid identifies accounts by ECDSA signature, so only an EVM signer
 * has an account there. A Substrate account's derived H160 is a real address
 * on Hydration's EVM but nothing can sign for it, and querying Hyperliquid
 * with it would only ever show an empty account that looks like the user's.
 * Every account hook keys off this, so those users see nothing at all.
 */
export const usePerpsAddress = () => {
  const wallet = useWallet()
  const signer = wallet?.signer

  return isEthereumSigner(signer) ? signer.address : ""
}

const usePerpsMarkets = () => {
  const { data, isLoading } = useQuery(
    metaAndAssetCtxsQuery(HYPERLIQUID.isTestnet),
  )

  const markets = useMemo<PerpsMarket[]>(() => {
    if (!data) return []

    const [meta, ctxs] = data

    // Delisted assets are skipped here, not filtered first: contexts are
    // aligned by index with the full universe.
    return meta.universe.flatMap((asset, index) =>
      asset.isDelisted
        ? []
        : {
            type: "perp" as const,
            symbol: asset.name,
            wire: asset.name,
            maxLeverage: asset.maxLeverage,
            isIsolatedOnly: !!asset.marginMode || !!asset.onlyIsolated,
            isStrictIsolated: asset.marginMode === "strictIsolated",
            szDecimals: asset.szDecimals,
            markPx: ctxs[index]?.markPx ?? "0",
            midPx: ctxs[index]?.midPx ?? ctxs[index]?.markPx ?? "0",
            funding: ctxs[index]?.funding ?? "0",
            openInterest: ctxs[index]?.openInterest ?? "0",
            dayNtlVlm: ctxs[index]?.dayNtlVlm ?? "0",
            prevDayPx: ctxs[index]?.prevDayPx ?? "0",
          },
    )
  }, [data])

  return { markets, isLoading }
}

/**
 * Keeps the perp and spot market contexts live. Mounted once by the page, the
 * market hooks read the queries these write into.
 */
export const useMarketStreams = () => {
  usePerpsStream<MetaAndAssetCtxsResponse, AssetCtxsEvent>({
    queryKey: hyperliquidQueryKeys.metaAndAssetCtxs(HYPERLIQUID.isTestnet),
    // No `dex` means the main dex, the only one listed here.
    subscribe: (client, listener) => client.assetCtxs(listener),
    update: (data, { ctxs }) => data && [data[0], ctxs],
  })

  usePerpsStream<SpotMetaAndAssetCtxsResponse, SpotAssetCtxsEvent>({
    queryKey: hyperliquidQueryKeys.spotMetaAndAssetCtxs(HYPERLIQUID.isTestnet),
    subscribe: (client, listener) => client.spotAssetCtxs(listener),
    update: (data, ctxs) => data && [data[0], ctxs],
  })
}

/**
 * Keeps the account's positions, orders, balances and the ticket limits for
 * `coin` live. Mounted once by the page; every message is a full snapshot, so
 * it replaces the cached data outright. Pass an empty `coin` (spot markets)
 * to skip the ticket limits.
 */
export const useAccountStreams = (coin: string) => {
  const address = usePerpsAddress()
  const user = address as `0x${string}`
  const { isTestnet } = HYPERLIQUID

  usePerpsStream<ActiveAssetDataResponse, ActiveAssetDataEvent>({
    queryKey: hyperliquidQueryKeys.activeAssetData(isTestnet, address, coin),
    subscribe: (client, listener) =>
      client.activeAssetData({ user, coin }, listener),
    update: (_, event) => event,
    enabled: !!address && !!coin,
  })

  usePerpsStream<ClearinghouseStateResponse, ClearinghouseStateEvent>({
    queryKey: hyperliquidQueryKeys.clearinghouseState(isTestnet, address),
    subscribe: (client, listener) =>
      client.clearinghouseState({ user }, listener),
    update: (_, { clearinghouseState }) => clearinghouseState,
    enabled: !!address,
  })

  usePerpsStream<FrontendOpenOrdersResponse, OpenOrdersEvent>({
    queryKey: hyperliquidQueryKeys.openOrders(isTestnet, address),
    subscribe: (client, listener) => client.openOrders({ user }, listener),
    update: (_, { orders }) => orders,
    enabled: !!address,
  })

  usePerpsStream<SpotClearinghouseStateResponse, SpotStateEvent>({
    queryKey: hyperliquidQueryKeys.spotClearinghouseState(isTestnet, address),
    subscribe: (client, listener) => client.spotState({ user }, listener),
    update: (_, { spotState }) => spotState,
    enabled: !!address,
  })
}

export const usePerpsAccount = () => {
  const address = usePerpsAddress()

  return useQuery(clearinghouseStateQuery(HYPERLIQUID.isTestnet, address))
}

/**
 * An address only exists on Hyperliquid once it has deposited. Until then
 * every action, the builder approval included, is rejected with an opaque
 * error, so the UI has to know before it offers the approval.
 */
export const useHyperliquidAccount = () => {
  const address = usePerpsAddress()
  const query = useQuery(userRoleQuery(HYPERLIQUID.isTestnet, address))

  // A failed lookup must not block the flow — the approval itself reports
  // a missing account clearly enough if it comes to that.
  return {
    ...query,
    exists: query.isError || (!!query.data && query.data.role !== "missing"),
  }
}

/** The account's current leverage and tradable balance for one perp market. */
export const useActiveAssetData = (coin: string, enabled = true) => {
  const address = usePerpsAddress()
  const options = activeAssetDataQuery(HYPERLIQUID.isTestnet, address, coin)

  return useQuery({ ...options, enabled: enabled && options.enabled })
}

/**
 * Hyperliquid returns 0 when the user has never approved our builder address,
 * which is the gate the order form sits behind.
 */
export const useBuilderApproval = () => {
  const address = usePerpsAddress()

  const query = useQuery(
    maxBuilderFeeQuery(HYPERLIQUID.isTestnet, address, HYPERLIQUID.builder),
  )

  return { ...query, isApproved: (query.data ?? 0) >= HYPERLIQUID.fee }
}

/**
 * Unified-account and portfolio-margin users back perps with spot collateral
 * that `clearinghouseState` leaves out, so client-side liquidation maths is
 * wrong for them.
 */
export const useIsUnifiedMargin = () => {
  const address = usePerpsAddress()
  const { data } = useQuery(
    userAbstractionQuery(HYPERLIQUID.isTestnet, address),
  )

  return data === "unifiedAccount" || data === "portfolioMargin"
}

/** Hyperliquid's base-tier rates, used until the account's own rates load. */
const DEFAULT_FEE_RATES = {
  perp: { taker: 0.00045, maker: 0.00015 },
  spot: { taker: 0.0007, maker: 0.0004 },
}

/** The account's Hyperliquid taker and maker rates, as fractions. */
export const useFeeRates = (type: MarketType) => {
  const address = usePerpsAddress()
  const { data } = useQuery(userFeesQuery(HYPERLIQUID.isTestnet, address))

  if (!data) return DEFAULT_FEE_RATES[type]

  return type === "spot"
    ? {
        taker: Number(data.userSpotCrossRate),
        maker: Number(data.userSpotAddRate),
      }
    : { taker: Number(data.userCrossRate), maker: Number(data.userAddRate) }
}

export const useOpenOrders = () => {
  const address = usePerpsAddress()

  return useQuery(openOrdersQuery(HYPERLIQUID.isTestnet, address))
}

const useSpotMarkets = () => {
  const { data, isLoading } = useQuery(
    spotMetaAndAssetCtxsQuery(HYPERLIQUID.isTestnet),
  )

  const markets = useMemo<PerpsMarket[]>(() => {
    if (!data) return []

    const [meta, ctxs] = data
    // Spot contexts are keyed by wire name, not array position.
    const byCoin = new Map(ctxs.map((ctx) => [ctx.coin, ctx]))

    return (
      meta.universe
        .map((pair) => {
          const baseToken = meta.tokens[pair.tokens[0] ?? -1]
          const base = baseToken?.name
          const quote = meta.tokens[pair.tokens[1] ?? -1]?.name

          const ctx = byCoin.get(pair.name)

          return {
            type: "spot" as const,
            symbol: base && quote ? `${base}/${quote}` : pair.name,
            wire: pair.name,
            maxLeverage: 1,
            isIsolatedOnly: false,
            isStrictIsolated: false,
            szDecimals: baseToken?.szDecimals ?? 0,
            markPx: ctx?.midPx ?? "",
            midPx: ctx?.midPx ?? "",
            funding: "0",
            openInterest: "0",
            dayNtlVlm: ctx?.dayNtlVlm ?? "0",
            prevDayPx: ctx?.prevDayPx ?? "0",
          }
        })
        // Unquoted pairs have no mid and cannot be priced in the ticket.
        .filter((market) => market.symbol.endsWith("/USDC") && market.markPx)
    )
  }, [data])

  return { markets, isLoading }
}

/**
 * All non-zero spot token balances for the connected account. Portfolio margin
 * can borrow, which makes one negative.
 */
export const useSpotBalances = () => {
  const address = usePerpsAddress()
  const { data, isLoading } = useQuery(
    spotClearinghouseStateQuery(HYPERLIQUID.isTestnet, address),
  )

  const balances = useMemo(
    () => (data?.balances ?? []).filter((b) => Number(b.total) !== 0),
    [data],
  )

  return { balances, isLoading }
}

/** Spot USDC, split into what the account can move and what is tied up. */
export const useSpotUsdc = () => {
  const { balances, isLoading } = useSpotBalances()
  const usdc = balances.find((balance) => balance.coin === "USDC")

  return {
    free: usdc ? freeSpotBalance(usdc) : "0",
    held: usdc ? heldSpotBalance(usdc) : "0",
    isLoading,
  }
}

/**
 * USDC that can be added to an isolated position. A unified account keeps it in
 * spot, where the perps account's `withdrawable` doesn't count it.
 */
export const useAddableMargin = () => {
  const { data: account, isLoading: isAccountLoading } = usePerpsAccount()
  const { free, isLoading: isSpotLoading } = useSpotUsdc()
  const isUnified = useIsUnifiedMargin()

  return isUnified
    ? { addable: Number(free), isLoading: isSpotLoading }
    : {
        addable: Number(account?.withdrawable ?? 0),
        isLoading: isAccountLoading,
      }
}

/** Both universes together, ordered by 24h volume like Hyperliquid's own list. */
export const useAllMarkets = () => {
  const perps = usePerpsMarkets()
  const spot = useSpotMarkets()

  const markets = useMemo(
    () =>
      [...perps.markets, ...spot.markets].sort(
        (a, b) => Number(b.dayNtlVlm) - Number(a.dayNtlVlm),
      ),
    [perps.markets, spot.markets],
  )

  return { markets, isLoading: perps.isLoading || spot.isLoading }
}

export type PerpsBalance = {
  coin: string
  /** The perps account's USDC, as opposed to a spot token balance. */
  isPerps: boolean
  total: number
  available: number
  /** In USD. */
  value: number
}

/**
 * The perps USDC row first, then every non-zero spot balance. A unified
 * account's spot USDC already includes its perps value, so it gets no perps row.
 */
export const usePerpsBalances = () => {
  const { data: account, isLoading: isAccountLoading } = usePerpsAccount()
  const { balances: spot, isLoading: isSpotLoading } = useSpotBalances()
  const { markets } = useAllMarkets()
  const isUnified = useIsUnifiedMargin()

  const balances = useMemo<PerpsBalance[]>(() => {
    const perpsTotal = Number(account?.marginSummary.accountValue ?? 0)
    const perps: PerpsBalance[] =
      perpsTotal > 0 && !isUnified
        ? [
            {
              coin: "USDC",
              isPerps: true,
              total: perpsTotal,
              available: Number(account?.withdrawable ?? 0),
              value: perpsTotal,
            },
          ]
        : []

    // Spot tokens are priced off their USDC pair; USDC is worth its own total.
    const priceOf = (coin: string) =>
      coin === "USDC"
        ? 1
        : Number(markets.find((m) => m.symbol === `${coin}/USDC`)?.markPx ?? 0)

    return [
      ...perps,
      ...spot.map((balance) => {
        const total = Number(balance.total)

        return {
          coin: balance.coin,
          isPerps: false,
          total,
          available: Number(freeSpotBalance(balance)),
          value: total * priceOf(balance.coin),
        }
      }),
    ]
  }, [account, spot, markets, isUnified])

  return { balances, isLoading: isAccountLoading || isSpotLoading }
}

export type PerpsPosition = {
  coin: string
  isLong: boolean
  /** Signed, as Hyperliquid reports it; a full close sends exactly its absolute value. */
  szi: string
  /** Absolute, in the coin. */
  size: number
  leverage: number
  isIsolated: boolean
  /** In USD, like every figure below except the prices. */
  value: number
  entryPx: number
  markPx: number | null
  pnl: number
  /** As a percentage, e.g. 15.85. */
  roe: number
  liquidationPx: number | null
  margin: number
  /** Whole-position triggers. */
  tp: PositionTrigger | null
  sl: PositionTrigger | null
}

export const usePerpsPositions = () => {
  const { data: account, isLoading: isAccountLoading } = usePerpsAccount()
  const { data: orders } = useOpenOrders()
  const { markets } = useAllMarkets()

  const positions = useMemo<PerpsPosition[]>(
    () =>
      (account?.assetPositions ?? []).map(({ position }) => {
        const szi = Number(position.szi)
        const markPx = markets.find((m) => m.symbol === position.coin)?.markPx

        return {
          coin: position.coin,
          isLong: szi > 0,
          szi: position.szi,
          size: Math.abs(szi),
          leverage: position.leverage.value,
          isIsolated: position.leverage.type === "isolated",
          value: Number(position.positionValue),
          entryPx: Number(position.entryPx),
          markPx: markPx ? Number(markPx) : null,
          pnl: Number(position.unrealizedPnl),
          roe: Number(position.returnOnEquity) * 100,
          liquidationPx: position.liquidationPx
            ? Number(position.liquidationPx)
            : null,
          margin: Number(position.marginUsed),
          ...getPositionTpsl(orders ?? [], position.coin, szi > 0),
        }
      }),
    [account, orders, markets],
  )

  return { positions, isLoading: isAccountLoading }
}

type FrontendOpenOrder = FrontendOpenOrdersResponse[number]

export type PerpsOrder = {
  oid: number
  /**
   * The page's market symbol (`BTC`, `PURR/USDC`), which is also what orders
   * and cancels take. Markets the page doesn't list keep their wire name.
   */
  symbol: string
  isSpot: boolean
  /** The page lists this market, so its cell can switch to it. */
  isListed: boolean
  /** When it was placed, in ms. */
  timestamp: number
  orderType: FrontendOpenOrder["orderType"]
  isBuy: boolean
  isReduceOnly: boolean
  /** A whole-position TP/SL, sized by the position rather than the order. */
  isPositionTpsl: boolean
  /** The original size, in the base coin. */
  size: number
  filled: number
  /** Null when it fills at market. */
  price: number | null
  trigger: OrderTrigger | null
}

/** Order rows name spot markets by wire (`@107`); the page names them by pair. */
const useMarketsByWire = () => {
  const { markets } = useAllMarkets()

  return useMemo(
    () => new Map(markets.map((market) => [market.wire, market])),
    [markets],
  )
}

const toPerpsOrder = (
  order: FrontendOpenOrder,
  markets: Map<string, PerpsMarket>,
): PerpsOrder => {
  const market = markets.get(order.coin)
  const size = Number(order.origSz)

  return {
    oid: order.oid,
    symbol: market?.symbol ?? order.coin,
    isSpot: market
      ? market.type === "spot"
      : order.coin.startsWith("@") || order.coin.includes("/"),
    isListed: !!market,
    timestamp: order.timestamp,
    orderType: order.orderType,
    isBuy: order.side === "B",
    isReduceOnly: order.reduceOnly,
    isPositionTpsl: order.isPositionTpsl,
    size,
    filled: size - Number(order.sz),
    price: isMarketOrderType(order.orderType) ? null : Number(order.limitPx),
    trigger: getOrderTrigger(order),
  }
}

export const usePerpsOpenOrders = () => {
  const { data, isLoading } = useOpenOrders()
  const markets = useMarketsByWire()

  const orders = useMemo(
    () => (data ?? []).map((order) => toPerpsOrder(order, markets)),
    [data, markets],
  )

  return { orders, isLoading }
}

export type PerpsHistoricalOrder = PerpsOrder & {
  status: OrderStatusKind
  /** When the status last changed, in ms. */
  statusTimestamp: number
}

/** Fetched afresh on every mount: there is no stream for order history. */
export const usePerpsOrderHistory = () => {
  const address = usePerpsAddress()
  const { data, isLoading } = useQuery({
    ...historicalOrdersQuery(HYPERLIQUID.isTestnet, address),
    refetchOnMount: "always",
  })
  const markets = useMarketsByWire()

  const orders = useMemo<PerpsHistoricalOrder[]>(
    () =>
      (data ?? [])
        .map(({ order, status, statusTimestamp }) => ({
          ...toPerpsOrder(order, markets),
          status: getOrderStatusKind(status),
          statusTimestamp,
        }))
        .sort((a, b) => b.statusTimestamp - a.statusTimestamp),
    [data, markets],
  )

  return { orders, isLoading }
}
