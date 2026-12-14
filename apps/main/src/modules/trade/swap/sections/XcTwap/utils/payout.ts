import { XcIntentsTrade } from "@galacticcouncil/xc-intents"

/** Paid out as each order arrives, or batched over a percent of the orders */
export type XcPayoutChoice = "order" | number

export type XcPayoutOption = {
  readonly choice: XcPayoutChoice
  /** Orders a payout is expected to take */
  readonly everyNOrders: number
  /** Expected payouts, the last one partial */
  readonly payouts: number
  /** Undefined for every order: the SDK's default is the route minimum */
  readonly minDelivery: bigint | undefined
}

type PayoutEstimate = Pick<
  XcIntentsTrade,
  "amountOut" | "minAmountOut" | "tranches"
> & { readonly destination: Pick<XcIntentsTrade["destination"], "routeMin"> }

const PAYOUT_PERCENTS = [10, 25, 50, 100]
/** Room for the relay fee ceiling to rise between the estimate and the signing */
const MIN_DELIVERY_PERCENT = 95n

const ceilDiv = (a: bigint, b: bigint) => (a + b - 1n) / b

/**
 * Payout options, each with fewer payouts than the one before.
 *
 * The router holds anything below minDelivery until the terms' deadline, so a
 * batch is sized on the least its orders can deliver: it never waits for more
 * orders than its share. Orders usually deliver more, so it's reached earlier.
 */
export const getPayoutOptions = ({
  amountOut,
  minAmountOut,
  tranches,
  destination,
}: PayoutEstimate): XcPayoutOption[] => {
  const options: XcPayoutOption[] = [
    {
      choice: "order",
      everyNOrders: 1,
      payouts: tranches,
      minDelivery: undefined,
    },
  ]
  if (amountOut <= 0n || tranches <= 0) return options

  for (const percent of PAYOUT_PERCENTS) {
    const maxOrders = BigInt(Math.ceil((tranches * percent) / 100))
    const minDelivery =
      (maxOrders * minAmountOut * MIN_DELIVERY_PERCENT) /
      (BigInt(tranches) * 100n)
    // xc-intents rejects a minDelivery under the route minimum
    if (minDelivery <= destination.routeMin) continue

    const everyNOrders = Number(
      ceilDiv(minDelivery * BigInt(tranches), amountOut),
    )
    const payouts = Math.ceil(tranches / everyNOrders)
    if (payouts >= options[options.length - 1]!.payouts) continue

    options.push({ choice: percent, everyNOrders, payouts, minDelivery })
  }

  return options
}

/**
 * The chosen option, or the next smaller batch when this order count doesn't
 * offer it: the count moves with the estimate, and the choice must not reset
 */
export const getSelectedPayout = (
  estimate: PayoutEstimate,
  choice: XcPayoutChoice,
): XcPayoutOption => {
  const options = getPayoutOptions(estimate)
  if (choice === "order") return options[0]!

  return (
    options.findLast(
      (option) => option.choice !== "order" && option.choice <= choice,
    ) ?? options[0]!
  )
}

export const getYouReceive = (
  amount: bigint,
  payouts: number,
  payoutFee: bigint,
) => {
  const received = amount - BigInt(payouts) * payoutFee

  return received > 0n ? received : 0n
}
