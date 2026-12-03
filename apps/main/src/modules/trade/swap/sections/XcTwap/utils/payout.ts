export type XcPayoutEvery = number | "end"

const ceilDiv = (a: bigint, b: bigint) => (a + b - 1n) / b

export const getMinDelivery = ({
  payoutEvery,
  amountOut,
  tranches,
  routeMin,
}: {
  payoutEvery: number | "end"
  amountOut: bigint
  tranches: number
  routeMin: bigint
}) => {
  const batch =
    payoutEvery === "end" || tranches <= 0
      ? amountOut
      : (BigInt(payoutEvery) * amountOut) / BigInt(tranches)

  // xc-intents rejects minDelivery under routeMin (MinDeliveryBelowRouteMin),
  // including at the end and when an OrderTooSmall estimate gives amountOut 0
  return batch > routeMin ? batch : routeMin
}

export const getPayoutCount = (amountOut: bigint, minDelivery: bigint) =>
  minDelivery > 0n ? Number(ceilDiv(amountOut, minDelivery)) : 0

export const getYouReceive = (
  amount: bigint,
  payouts: number,
  payoutFee: bigint,
) => {
  const received = amount - BigInt(payouts) * payoutFee

  return received > 0n ? received : 0n
}

/** What the user picks: every order, a share of the orders (percent), or the end */
export type XcPayoutChoice = "order" | number | "end"

const PAYOUT_PERCENTS = [10, 25, 50]
/** How far (percentage points) a rounded share may drift from its label before it is hidden */
const PAYOUT_PERCENT_TOLERANCE = 1

/** Orders per payout for a choice; a share rounds up. A share that reaches the last order, or rounds far off its label (50% of 3 is 2 orders, 67%), is the end */
export const resolvePayoutEvery = (
  choice: XcPayoutChoice,
  tranches: number,
): XcPayoutEvery => {
  if (choice === "end") return "end"

  const n = choice === "order" ? 1 : Math.ceil((tranches * choice) / 100)

  const drift = choice === "order" ? 0 : Math.abs((n / tranches) * 100 - choice)

  return n < tranches && drift <= PAYOUT_PERCENT_TOLERANCE ? n : "end"
}

/** Payout options for a TWAP: every order, fixed shares, the end. Choices that land on the same N collapse into the first; choices that resolve to the end are hidden */
export const getPayoutFrequencies = (tranches: number) => {
  const choices: XcPayoutChoice[] = ["order", ...PAYOUT_PERCENTS, "end"]
  const options: {
    choice: XcPayoutChoice
    everyNOrders: XcPayoutEvery
    payouts: number
  }[] = []

  for (const choice of choices) {
    const everyNOrders = resolvePayoutEvery(choice, tranches)
    // a choice that resolves to the end is hidden, only "end" itself shows it
    if (everyNOrders === "end" && choice !== "end") continue
    if (options.some((o) => o.everyNOrders === everyNOrders)) continue

    const payouts =
      everyNOrders === "end" ? 1 : Math.ceil(tranches / everyNOrders)
    options.push({ choice, everyNOrders, payouts })
  }

  return options
}
