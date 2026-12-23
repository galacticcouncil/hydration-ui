import { type IntentOutcome } from "@/modules/transactions/utils/toasts/intentOutcomes"
import { getPlacedIntentId } from "@/modules/transactions/utils/toasts/successToastUpdate"
import { type TSuccessResult } from "@/states/transactions"

export type InlineSwapSubmitted =
  | { kind: "intent"; intentId: string; deadline: number }
  | { kind: "router"; amountOut?: bigint }

export type InlineSwapSettlement =
  | { status: "pending" }
  | { status: "success"; amountOut: bigint }
  | { status: "unfilled" }
  | { status: "lost" }

export const getInlineSwapSettlement = ({
  submitted,
  outcomes,
  balanceBefore,
  balance,
  now,
}: {
  submitted: InlineSwapSubmitted
  outcomes: ReadonlyArray<IntentOutcome>
  balanceBefore: bigint
  balance: bigint
  now: number
}): InlineSwapSettlement => {
  // The fee and the payout land in the same block
  if (submitted.kind === "router")
    return balance !== balanceBefore
      ? {
          status: "success",
          amountOut: submitted.amountOut ?? balance - balanceBefore,
        }
      : { status: "pending" }

  const outcome = outcomes.find(({ id }) => String(id) === submitted.intentId)
  if (outcome?.kind === "unfilled") return { status: "unfilled" }
  // The fee may be taken from the asset out before the fill, so only a rise is
  // the payout. One worth less than the fee never rises: stop at the deadline
  if (outcome?.kind === "resolved")
    return balance > balanceBefore || now > submitted.deadline
      ? { status: "success", amountOut: outcome.amountOut }
      : { status: "pending" }
  return now > submitted.deadline ? { status: "lost" } : { status: "pending" }
}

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

export const getInlineSwapSubmitted = (
  result: TSuccessResult,
  assetOut: string,
  deadline: number,
): InlineSwapSubmitted => {
  const intentId = getPlacedIntentId(result)
  return intentId
    ? { kind: "intent", intentId, deadline }
    : { kind: "router", amountOut: readAmountOut(result, assetOut) }
}
