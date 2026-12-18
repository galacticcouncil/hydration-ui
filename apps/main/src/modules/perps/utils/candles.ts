import { CandleSnapshotResponse } from "@galacticcouncil/hyperliquid/queries"
import { CandleEvent } from "@galacticcouncil/hyperliquid/subscriptions"

/**
 * Folds a streamed candle into the history: the open candle is replaced in
 * place, a newer one is appended, an older one is ignored. Messages before
 * the snapshot are dropped.
 */
export const mergeCandle = (
  candles: CandleSnapshotResponse | undefined,
  candle: CandleEvent,
): CandleSnapshotResponse | undefined => {
  const last = candles?.at(-1)
  if (!candles || !last || candle.t < last.t) return candles
  return candle.t === last.t
    ? [...candles.slice(0, -1), candle]
    : [...candles, candle]
}
