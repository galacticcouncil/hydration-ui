import type {
  MarketPositions,
  MarketReserves,
} from "@galacticcouncil/money-market/types"
import { type Hex, isAddressEqual } from "viem"

type GiftReserve = Pick<
  MarketReserves["reserves"][number],
  "underlyingAsset" | "aTokenAddress"
>
type GiftBalance = Pick<
  MarketPositions["positions"][number],
  "underlyingAsset" | "scaledATokenBalance"
>

/**
 * aTokens of other reserves that someone sent to a position. `close` pays out
 * everything but these, so they have to be moved out with `execute`.
 */
export const getGiftATokens = (
  reserves: GiftReserve[],
  balances: GiftBalance[],
  aCollateral: Hex,
): Hex[] => {
  const held = balances.filter((b) => BigInt(b.scaledATokenBalance) > 0n)

  return reserves
    .filter(
      ({ underlyingAsset, aTokenAddress }) =>
        !isAddressEqual(aTokenAddress, aCollateral) &&
        held.some((b) => isAddressEqual(b.underlyingAsset, underlyingAsset)),
    )
    .map(({ aTokenAddress }) => aTokenAddress)
}
