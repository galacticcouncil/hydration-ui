import { type Hex, type Log, parseEventLogs } from "viem"

import {
  AAVE_WITHDRAW_EVENT,
  ERC20_TRANSFER_EVENT,
} from "@/modules/strategies/looper/config/abi"

export type ClosePayout = {
  /** The NFT's holder, whom the contract pays. */
  owner: Hex
  /** What the pool withdrew to the owner, collateral base units. */
  collateral: bigint
  /** The debt asset left once the debt was repaid. */
  debt: bigint
  /** Collateral the position held outside the pool. */
  looseCollateral: bigint
  /** Any other asset it sent the owner, such as the fee refund. */
  refunds: { token: Hex; amount: bigint }[]
}

type CloseParties = {
  pool: Hex
  position: Hex
  collateral: Hex
  debt: Hex
}

const isSame = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

export const getClosePayout = (
  logs: Log[],
  { pool, position, collateral, debt }: CloseParties,
): ClosePayout => {
  const events = parseEventLogs({
    abi: [AAVE_WITHDRAW_EVENT, ERC20_TRANSFER_EVENT],
    logs,
  })
  const withdrawal = events.find(
    (event) =>
      event.eventName === "Withdraw" &&
      isSame(event.address, pool) &&
      isSame(event.args.reserve, collateral) &&
      isSame(event.args.user, position),
  )
  if (withdrawal?.eventName !== "Withdraw")
    throw new Error("The close's withdrawal wasn't found")
  const owner = withdrawal.args.to

  const sent = new Map<string, { token: Hex; amount: bigint }>()
  for (const event of events) {
    if (
      event.eventName !== "Transfer" ||
      !isSame(event.args.from, position) ||
      !isSame(event.args.to, owner)
    )
      continue
    const key = event.address.toLowerCase()
    const amount = (sent.get(key)?.amount ?? 0n) + event.args.value
    sent.set(key, { token: event.address, amount })
  }
  const take = (token: Hex) => {
    const amount = sent.get(token.toLowerCase())?.amount ?? 0n
    sent.delete(token.toLowerCase())
    return amount
  }

  return {
    owner,
    collateral: withdrawal.args.amount,
    debt: take(debt),
    looseCollateral: take(collateral),
    refunds: [...sent.values()],
  }
}
