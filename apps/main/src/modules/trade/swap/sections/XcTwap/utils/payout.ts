export const getYouReceive = (
  amount: bigint,
  payouts: number,
  payoutFee: bigint,
) => {
  const received = amount - BigInt(payouts) * payoutFee

  return received > 0n ? received : 0n
}
