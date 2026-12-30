import { formatUnits, type Hex, maxUint256 } from "viem"

import { type Stall } from "@/modules/strategies/looper/config/abi"
import {
  type Liquidation,
  type PrimeClaim,
} from "@/modules/strategies/looper/hooks/usePositionPnlHistory"
import { type ClosePayout } from "@/modules/strategies/looper/utils/closePayout"
import { toUsd } from "@/modules/strategies/looper/utils/entryPrice"
import { type PositionEvent } from "@/modules/strategies/looper/utils/positionEvents"

type ActivityRowBase = {
  block: bigint
  transactionHash: Hex
  /** Collateral base units, or raw PRIME on a claim. */
  amount: bigint | null
}

type DepositRow = ActivityRowBase & {
  type: "Opened" | "Added" | "Re-opened"
  building: boolean
  /** WAD. */
  leverage?: bigint
}

type WithdrawnRow = ActivityRowBase & {
  type: "Withdrawn"
  pending: boolean
  requested: bigint
  paid?: bigint
}

type ClosedRow = ActivityRowBase & {
  type: "Closed"
  pending: boolean
  payout?: ClosePayout
}

type PausedRow = ActivityRowBase & {
  type: "Paused"
  reason: Stall
  /** Debt base units: all of it on a close, else what the withdraw still needs. */
  remainder: bigint
}

type LiquidatedRow = ActivityRowBase & {
  type: "Liquidated"
  /** Debt base units. */
  repaid: bigint
}

type PlainRow = ActivityRowBase & {
  type: "Cancelled" | "Resumed" | "PrimeClaimed"
}

export type ActivityRow =
  | DepositRow
  | WithdrawnRow
  | ClosedRow
  | PausedRow
  | LiquidatedRow
  | PlainRow

export const activityTypeKeys = {
  Opened: "opened",
  Added: "added",
  "Re-opened": "reopened",
  Withdrawn: "withdrawn",
  Closed: "closed",
  Paused: "paused",
  Cancelled: "cancelled",
  Resumed: "resumed",
  Liquidated: "liquidated",
  PrimeClaimed: "primeClaimed",
} as const satisfies Record<ActivityRow["type"], string>

export const isUnfinished = (row: ActivityRow) =>
  ("building" in row && row.building) || ("pending" in row && row.pending)

/** The oracle answers 0 for a price it doesn't have. */
export const toAmountUsd = (
  amount: bigint | null,
  decimals: number,
  price: bigint,
) =>
  amount === null || price === 0n
    ? null
    : Number(formatUnits(amount, decimals)) * toUsd(price)

type Entry = { row: ActivityRow; logIndex: number }

type EventOf<TName extends PositionEvent["eventName"]> = Extract<
  PositionEvent,
  { eventName: TName }
>

const locate = ({ blockNumber, transactionHash }: PositionEvent) => ({
  block: blockNumber,
  transactionHash,
})

const toPendingRow = (
  request: EventOf<"WithdrawRequested">,
): WithdrawnRow | ClosedRow => {
  const { amount } = request.args
  return amount === maxUint256
    ? { ...locate(request), type: "Closed", amount: null, pending: true }
    : {
        ...locate(request),
        type: "Withdrawn",
        amount,
        pending: true,
        requested: amount,
      }
}

const compareNewestFirst = (a: Entry, b: Entry) =>
  a.row.block === b.row.block
    ? b.logIndex - a.logIndex
    : a.row.block < b.row.block
      ? 1
      : -1

/** @param events in chain order */
export const toActivityRows = (
  events: readonly PositionEvent[],
  claims: readonly PrimeClaim[],
  payouts: ReadonlyMap<Hex, ClosePayout>,
  liquidations: readonly Liquidation[] = [],
): ActivityRow[] => {
  const entries: Entry[] = []
  let depositType: DepositRow["type"] = "Opened"
  let ramp: DepositRow | undefined
  let request: EventOf<"WithdrawRequested"> | undefined
  let isStopped = false

  for (const event of events) {
    const add = (row: ActivityRow) =>
      entries.push({ row, logIndex: event.logIndex })

    switch (event.eventName) {
      case "Deposited":
        ramp = {
          ...locate(event),
          type: depositType,
          amount: event.args.amount,
          building: true,
        }
        add(ramp)
        depositType = "Added"
        isStopped = false
        break
      case "LadderCompleted":
        if (ramp) {
          ramp.building = false
          ramp.leverage = event.args.leverage
        }
        ramp = undefined
        isStopped = false
        break
      case "WithdrawRequested":
        // the contract drops a stopped ramp, or a stopped earlier request that
        // paid nothing, for the new one; neither will ever finish
        if (ramp) ramp.building = false
        ramp = undefined
        request = event
        isStopped = false
        break
      case "Withdrawn": {
        const { requested, paid } = event.args
        add({
          ...locate(event),
          type: "Withdrawn",
          amount: paid,
          pending: false,
          requested,
          paid,
        })
        request = undefined
        isStopped = false
        break
      }
      case "Closed": {
        const payout = payouts.get(event.transactionHash)
        add({
          ...locate(event),
          type: "Closed",
          amount: payout ? payout.collateral + payout.looseCollateral : null,
          pending: false,
          payout,
        })
        request = undefined
        depositType = "Re-opened"
        isStopped = false
        break
      }
      case "LadderStopped":
        add({
          ...locate(event),
          type: "Paused",
          amount: null,
          reason: event.args.reason,
          remainder: event.args.remainder,
        })
        isStopped = true
        break
      case "Cancelled":
        add({ ...locate(event), type: "Cancelled", amount: null })
        isStopped = true
        break
      case "RungSubmitted":
      case "RungFilled":
      case "RungReturned":
        // `resume` emits nothing itself
        if (isStopped) add({ ...locate(event), type: "Resumed", amount: null })
        isStopped = false
        break
    }
  }

  if (request)
    entries.push({ row: toPendingRow(request), logIndex: request.logIndex })

  for (const { block, transactionHash, amount } of claims)
    entries.push({
      row: { type: "PrimeClaimed", block, transactionHash, amount },
      logIndex: -1,
    })

  for (const liquidation of liquidations)
    entries.push({ row: { type: "Liquidated", ...liquidation }, logIndex: -1 })

  return entries.sort(compareNewestFirst).map(({ row }) => row)
}
