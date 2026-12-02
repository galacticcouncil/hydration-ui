import { TokenReserves, TokenReserveType } from "@/api/balances/types"
import type { AccountIntentEntry } from "@/api/intents"

type Reserve = { readonly type: string; readonly amount: bigint }
type IntentData = AccountIntentEntry["intent"]["data"]

/**
 * All intents of an asset share one reserve. DCA intents hold their remaining
 * budget in it, the rest belongs to limit orders.
 */
export const splitReserves = (
  reserves: ReadonlyArray<Reserve>,
  intents: ReadonlyArray<IntentData>,
  tokenId: string,
): TokenReserves => {
  const amountOf = (type: TokenReserveType) =>
    reserves.find((reserve) => reserve.type === type)?.amount ?? 0n

  const intentReserve = amountOf(TokenReserveType.Intent)
  const intentTwap = intents.reduce(
    (sum, { type, value }) =>
      type === "Dca" && value.asset_in.toString() === tokenId
        ? sum + value.remaining_budget
        : sum,
    0n,
  )

  return {
    twap: amountOf(TokenReserveType.DCA) + intentTwap,
    limit: intentReserve > intentTwap ? intentReserve - intentTwap : 0n,
    otc: amountOf(TokenReserveType.OTC),
    xcm: amountOf(TokenReserveType.XCM),
  }
}
