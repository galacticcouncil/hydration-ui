import { queryOptions } from "@tanstack/react-query"

import { getInfoClient } from "@/client"

export type {
  ActiveAssetDataResponse,
  CandleSnapshotResponse,
  ClearinghouseStateResponse,
  FrontendOpenOrdersResponse,
  HistoricalOrdersResponse,
  MetaAndAssetCtxsResponse,
  SpotClearinghouseStateResponse,
  SpotMetaAndAssetCtxsResponse,
  UserAbstractionResponse,
} from "@nktkas/hyperliquid/api/info"

const network = (isTestnet: boolean) => (isTestnet ? "testnet" : "mainnet")

export const hyperliquidQueryKeys = {
  all: ["hyperliquid"] as const,
  maxBuilderFee: (isTestnet: boolean, user: string, builder: string) =>
    [
      ...hyperliquidQueryKeys.all,
      network(isTestnet),
      "maxBuilderFee",
      user,
      builder,
    ] as const,
  userRole: (isTestnet: boolean, user: string) =>
    [
      ...hyperliquidQueryKeys.all,
      network(isTestnet),
      "userRole",
      user,
    ] as const,
  metaAndAssetCtxs: (isTestnet: boolean) =>
    [
      ...hyperliquidQueryKeys.all,
      network(isTestnet),
      "metaAndAssetCtxs",
    ] as const,
  clearinghouseState: (isTestnet: boolean, user: string) =>
    [
      ...hyperliquidQueryKeys.all,
      network(isTestnet),
      "clearinghouseState",
      user,
    ] as const,
  activeAssetData: (isTestnet: boolean, user: string, coin: string) =>
    [
      ...hyperliquidQueryKeys.all,
      network(isTestnet),
      "activeAssetData",
      user,
      coin,
    ] as const,
  candles: (isTestnet: boolean, coin: string, interval: CandleInterval) =>
    [
      ...hyperliquidQueryKeys.all,
      network(isTestnet),
      "candles",
      coin,
      interval,
    ] as const,
  openOrders: (isTestnet: boolean, user: string) =>
    [
      ...hyperliquidQueryKeys.all,
      network(isTestnet),
      "openOrders",
      user,
    ] as const,
  historicalOrders: (isTestnet: boolean, user: string) =>
    [
      ...hyperliquidQueryKeys.all,
      network(isTestnet),
      "historicalOrders",
      user,
    ] as const,
  spotMetaAndAssetCtxs: (isTestnet: boolean) =>
    [
      ...hyperliquidQueryKeys.all,
      network(isTestnet),
      "spotMetaAndAssetCtxs",
    ] as const,
  spotClearinghouseState: (isTestnet: boolean, user: string) =>
    [
      ...hyperliquidQueryKeys.all,
      network(isTestnet),
      "spotClearinghouseState",
      user,
    ] as const,
  userAbstraction: (isTestnet: boolean, user: string) =>
    [
      ...hyperliquidQueryKeys.all,
      network(isTestnet),
      "userAbstraction",
      user,
    ] as const,
  userFees: (isTestnet: boolean, user: string) =>
    [
      ...hyperliquidQueryKeys.all,
      network(isTestnet),
      "userFees",
      user,
    ] as const,
}

export type CandleInterval = "1m" | "5m" | "15m" | "1h" | "4h" | "1d" | "1w"

/** Roughly 200 candles per interval, which fills the chart without overfetching. */
const CANDLE_LOOKBACK_MS: Record<CandleInterval, number> = {
  "1m": 200 * 60_000,
  "5m": 200 * 5 * 60_000,
  "15m": 200 * 15 * 60_000,
  "1h": 200 * 3_600_000,
  "4h": 200 * 4 * 3_600_000,
  "1d": 200 * 86_400_000,
  "1w": 200 * 7 * 86_400_000,
}

const user = (address: string) => ({ user: address as `0x${string}` })

/**
 * The fee, in tenths of a basis point, that the user has already approved for
 * our builder address. Returns 0 when no approval exists yet.
 */
export const maxBuilderFeeQuery = (
  isTestnet: boolean,
  address: string,
  builder: string,
) =>
  queryOptions({
    queryKey: hyperliquidQueryKeys.maxBuilderFee(isTestnet, address, builder),
    queryFn: () =>
      getInfoClient(isTestnet).maxBuilderFee({
        ...user(address),
        builder: builder as `0x${string}`,
      }),
    enabled: !!address && !!builder,
  })

/**
 * Whether the address exists on Hyperliquid at all. Every action — the
 * builder approval included — is rejected until the account has received its
 * first deposit, and the API reports such addresses as `missing`.
 */
export const userRoleQuery = (isTestnet: boolean, address: string) =>
  queryOptions({
    queryKey: hyperliquidQueryKeys.userRole(isTestnet, address),
    queryFn: () => getInfoClient(isTestnet).userRole(user(address)),
    enabled: !!address,
  })

/**
 * Perp universe plus per-asset mark price, funding and open interest. Not
 * polled: the `assetCtxs` stream keeps the contexts live.
 */
export const metaAndAssetCtxsQuery = (isTestnet: boolean) =>
  queryOptions({
    queryKey: hyperliquidQueryKeys.metaAndAssetCtxs(isTestnet),
    queryFn: () => getInfoClient(isTestnet).metaAndAssetCtxs(),
  })

/**
 * Perp account summary: margin, withdrawable balance and open positions. Not
 * polled: the `clearinghouseState` stream keeps it live.
 */
export const clearinghouseStateQuery = (isTestnet: boolean, address: string) =>
  queryOptions({
    queryKey: hyperliquidQueryKeys.clearinghouseState(isTestnet, address),
    queryFn: () => getInfoClient(isTestnet).clearinghouseState(user(address)),
    enabled: !!address,
  })

/**
 * Per-market account state: the leverage currently set for the asset (which
 * persists whether or not a position is open) and what is available to trade.
 * Not polled: the `activeAssetData` stream keeps it live.
 */
export const activeAssetDataQuery = (
  isTestnet: boolean,
  address: string,
  coin: string,
) =>
  queryOptions({
    queryKey: hyperliquidQueryKeys.activeAssetData(isTestnet, address, coin),
    queryFn: () =>
      getInfoClient(isTestnet).activeAssetData({ ...user(address), coin }),
    enabled: !!address && !!coin,
  })

/**
 * OHLCV history for one market. Not polled: the `candle` stream keeps the
 * newest candle live.
 */
export const candlesQuery = (
  isTestnet: boolean,
  coin: string,
  interval: CandleInterval,
) =>
  queryOptions({
    queryKey: hyperliquidQueryKeys.candles(isTestnet, coin, interval),
    queryFn: () =>
      getInfoClient(isTestnet).candleSnapshot({
        coin,
        interval,
        startTime: Date.now() - CANDLE_LOOKBACK_MS[interval],
      }),
    enabled: !!coin,
  })

/**
 * Resting orders for the account. `frontendOpenOrders`, unlike `openOrders`,
 * carries the trigger fields TP/SL orders need. Not polled: the `openOrders`
 * stream, which sends the same shape, keeps it live.
 */
export const openOrdersQuery = (isTestnet: boolean, address: string) =>
  queryOptions({
    queryKey: hyperliquidQueryKeys.openOrders(isTestnet, address),
    queryFn: () => getInfoClient(isTestnet).frontendOpenOrders(user(address)),
    enabled: !!address,
  })

/**
 * The account's latest 2000 orders, filled, cancelled or still open. There is
 * no stream for it, so it is re-fetched when it is shown.
 */
export const historicalOrdersQuery = (isTestnet: boolean, address: string) =>
  queryOptions({
    queryKey: hyperliquidQueryKeys.historicalOrders(isTestnet, address),
    queryFn: () => getInfoClient(isTestnet).historicalOrders(user(address)),
    enabled: !!address,
  })

/**
 * Spot universe plus per-pair context. Unlike perps, the context array is not
 * aligned with the universe array — entries must be matched on `coin`, which
 * is the pair's wire name (`@107`), not its display name. Not polled: the
 * `spotAssetCtxs` stream keeps the contexts live.
 */
export const spotMetaAndAssetCtxsQuery = (isTestnet: boolean) =>
  queryOptions({
    queryKey: hyperliquidQueryKeys.spotMetaAndAssetCtxs(isTestnet),
    queryFn: () => getInfoClient(isTestnet).spotMetaAndAssetCtxs(),
  })

/**
 * Spot token balances, which fund spot orders rather than perp margin. Not
 * polled: the `spotState` stream keeps them live.
 */
export const spotClearinghouseStateQuery = (
  isTestnet: boolean,
  address: string,
) =>
  queryOptions({
    queryKey: hyperliquidQueryKeys.spotClearinghouseState(isTestnet, address),
    queryFn: () =>
      getInfoClient(isTestnet).spotClearinghouseState(user(address)),
    enabled: !!address,
  })

/**
 * How the account is margined: `unifiedAccount` and `portfolioMargin` back
 * perps with spot collateral that `clearinghouseState` leaves out, so
 * client-side liquidation estimates are wrong for them.
 */
export const userAbstractionQuery = (isTestnet: boolean, address: string) =>
  queryOptions({
    queryKey: hyperliquidQueryKeys.userAbstraction(isTestnet, address),
    queryFn: () => getInfoClient(isTestnet).userAbstraction(user(address)),
    enabled: !!address,
    staleTime: Infinity,
  })

/** The account's Hyperliquid fee rates (taker = cross, maker = add). */
export const userFeesQuery = (isTestnet: boolean, address: string) =>
  queryOptions({
    queryKey: hyperliquidQueryKeys.userFees(isTestnet, address),
    queryFn: () => getInfoClient(isTestnet).userFees(user(address)),
    enabled: !!address,
    staleTime: 5 * 60_000,
  })
