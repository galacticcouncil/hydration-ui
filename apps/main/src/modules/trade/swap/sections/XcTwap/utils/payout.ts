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

/** Payout options for a TWAP: one per divisor of the order count */
export const getPayoutFrequencies = (tranches: number) => {
  const options: { everyNOrders: XcPayoutEvery; payouts: number }[] = []

  for (let n = 1; n < tranches; n++) {
    if (tranches % n === 0) {
      options.push({ everyNOrders: n, payouts: tranches / n })
    }
  }

  return [...options, { everyNOrders: "end" as const, payouts: 1 }]
}

/** A choice that no longer divides the order count falls back to the end */
export const resolvePayoutEvery = (
  payoutEvery: XcPayoutEvery,
  tranches: number,
): XcPayoutEvery =>
  payoutEvery !== "end" &&
  payoutEvery < tranches &&
  tranches % payoutEvery === 0
    ? payoutEvery
    : "end"
