import { type TSuccessResult } from "@/states/transactions"

/** The last `Router.Executed` into `assetOut` in a success result's events. */
export const readAmountOut = (
  result: TSuccessResult | void,
  assetOut: string,
) => {
  const events: unknown = result && "events" in result ? result.events : []
  if (!Array.isArray(events)) return undefined
  const executed = events
    .filter(
      (e) =>
        e?.type === "Router" &&
        e.value?.type === "Executed" &&
        String(e.value.value?.asset_out) === assetOut,
    )
    .pop()
  const amountOut: unknown = executed?.value.value.amount_out
  return typeof amountOut === "bigint" ? amountOut : undefined
}
