import { type Hex, maxUint256, pad, toHex } from "viem"
import { describe, expect, it } from "vitest"

import { RungKind, Stall } from "@/modules/strategies/looper/config/abi"
import { toActivityRows } from "@/modules/strategies/looper/utils/activity"
import { type ClosePayout } from "@/modules/strategies/looper/utils/closePayout"
import { type PositionEvent } from "@/modules/strategies/looper/utils/positionEvents"

const WAD = 10n ** 18n
const NO_PAYOUTS = new Map<Hex, ClosePayout>()

const txOf = (block: number) => pad(toHex(block))

const at = (block: number, logIndex = 0) => ({
  blockNumber: BigInt(block),
  logIndex,
  transactionHash: txOf(block),
})

const located = (block: number) => ({
  block: BigInt(block),
  transactionHash: txOf(block),
})

const deposited = (block: number, amount: bigint): PositionEvent => ({
  eventName: "Deposited",
  args: { amount },
  ...at(block),
})

const completed = (block: number, leverage = 3n * WAD): PositionEvent => ({
  eventName: "LadderCompleted",
  args: { leverage },
  ...at(block, 1),
})

const submitted = (block: number, kind = RungKind.Entry): PositionEvent => ({
  eventName: "RungSubmitted",
  args: { kind, nonce: 1n, amountIn: 10n, minOut: 9n },
  ...at(block, 1),
})

const filled = (block: number, kind = RungKind.Entry): PositionEvent => ({
  eventName: "RungFilled",
  args: { kind, nonce: 1n, amountOut: 10n },
  ...at(block),
})

const returned = (block: number): PositionEvent => ({
  eventName: "RungReturned",
  args: { kind: RungKind.Entry, nonce: 1n },
  ...at(block),
})

const stopped = (
  block: number,
  reason = Stall.FeeBudgetLow,
  remainder = 0n,
): PositionEvent => ({
  eventName: "LadderStopped",
  args: { reason, remainder },
  ...at(block, 2),
})

const cancelled = (block: number): PositionEvent => ({
  eventName: "Cancelled",
  args: [],
  ...at(block, 1),
})

const requested = (block: number, amount: bigint): PositionEvent => ({
  eventName: "WithdrawRequested",
  args: { amount },
  ...at(block),
})

const withdrawn = (
  block: number,
  amount: bigint,
  paid: bigint,
): PositionEvent => ({
  eventName: "Withdrawn",
  args: { requested: amount, paid },
  ...at(block, 1),
})

const closed = (block: number): PositionEvent => ({
  eventName: "Closed",
  args: [],
  ...at(block, 1),
})

const rowsOf = (...events: PositionEvent[]) =>
  toActivityRows(events, [], NO_PAYOUTS)

const typesOf = (...events: PositionEvent[]) =>
  rowsOf(...events).map(({ type }) => type)

describe("toActivityRows", () => {
  it("has no rows without events or claims", () => {
    expect(rowsOf()).toEqual([])
  })

  it("opens with the first deposit, building until the ladder completes", () => {
    const events = [deposited(1, 100n), submitted(1), filled(2), submitted(2)]
    const opened = { ...located(1), type: "Opened", amount: 100n }

    expect(rowsOf(...events)).toEqual([{ ...opened, building: true }])
    expect(rowsOf(...events, filled(3), completed(3))).toEqual([
      { ...opened, building: false, leverage: 3n * WAD },
    ])
  })

  it("adds with a later deposit, each with its own leverage, newest first", () => {
    expect(
      rowsOf(
        deposited(1, 100n),
        completed(2),
        deposited(3, 50n),
        completed(4, 2n * WAD),
      ),
    ).toEqual([
      {
        ...located(3),
        type: "Added",
        amount: 50n,
        building: false,
        leverage: 2n * WAD,
      },
      {
        ...located(1),
        type: "Opened",
        amount: 100n,
        building: false,
        leverage: 3n * WAD,
      },
    ])
  })

  it("pairs a withdraw request with what it paid", () => {
    const open = [deposited(1, 100n), completed(2)]
    const request = [requested(3, 40n), submitted(3, RungKind.Exit)]

    expect(rowsOf(...open, ...request)[0]).toEqual({
      ...located(3),
      type: "Withdrawn",
      amount: 40n,
      pending: true,
      requested: 40n,
    })

    const rows = rowsOf(
      ...open,
      ...request,
      filled(4, RungKind.Exit),
      withdrawn(4, 40n, 39n),
    )
    expect(rows).toHaveLength(2)
    expect(rows[0]).toEqual({
      ...located(4),
      type: "Withdrawn",
      amount: 39n,
      pending: false,
      requested: 40n,
      paid: 39n,
    })
  })

  it("pairs a full request with the close and its payout", () => {
    const events = [
      deposited(1, 100n),
      completed(2),
      requested(3, maxUint256),
      submitted(3, RungKind.Exit),
    ]
    expect(rowsOf(...events)[0]).toEqual({
      ...located(3),
      type: "Closed",
      amount: null,
      pending: true,
    })

    const payout: ClosePayout = {
      owner: "0x1",
      collateral: 90n,
      debt: 5n,
      looseCollateral: 2n,
      refunds: [{ token: "0x2", amount: 7n }],
    }
    const rows = toActivityRows(
      [...events, closed(4)],
      [],
      new Map([[txOf(4), payout]]),
    )
    expect(rows).toHaveLength(2)
    expect(rows[0]).toEqual({
      ...located(4),
      type: "Closed",
      amount: 92n,
      pending: false,
      payout,
    })
  })

  it("keeps a close whose payout wasn't read, without an amount", () => {
    expect(rowsOf(deposited(1, 100n), closed(2))[0]).toMatchObject({
      type: "Closed",
      amount: null,
      pending: false,
    })
  })

  it("re-opens with the first deposit after a close", () => {
    expect(
      typesOf(
        deposited(1, 100n),
        completed(2),
        requested(3, maxUint256),
        closed(4),
        deposited(5, 80n),
        completed(6),
        deposited(7, 10n),
      ),
    ).toEqual(["Added", "Re-opened", "Closed", "Opened"])
  })

  it("infers a resume from the first rung after a stop", () => {
    const rows = rowsOf(
      deposited(1, 100n),
      stopped(1),
      submitted(5),
      filled(6),
      submitted(6),
    )
    expect(rows).toEqual([
      { ...located(5), type: "Resumed", amount: null },
      {
        ...located(1),
        type: "Paused",
        amount: null,
        reason: Stall.FeeBudgetLow,
        remainder: 0n,
      },
      { ...located(1), type: "Opened", amount: 100n, building: true },
    ])
  })

  it("infers a resume after a cancel, whose returned rung comes first", () => {
    expect(
      typesOf(
        deposited(1, 100n),
        submitted(1),
        returned(2),
        cancelled(2),
        submitted(3),
      ),
    ).toEqual(["Resumed", "Cancelled", "Opened"])
  })

  it("doesn't take the rungs of a new request for a resume", () => {
    const rows = rowsOf(
      deposited(1, 100n),
      stopped(2),
      requested(3, 40n),
      submitted(3, RungKind.Exit),
    )
    expect(rows.map(({ type }) => type)).toEqual([
      "Withdrawn",
      "Paused",
      "Opened",
    ])
    expect(rows[2]).toMatchObject({ building: false })
  })

  it("drops a stopped request that a new one replaced", () => {
    expect(
      typesOf(
        deposited(1, 100n),
        completed(2),
        requested(3, 40n),
        stopped(4),
        requested(5, maxUint256),
        closed(6),
      ),
    ).toEqual(["Closed", "Paused", "Opened"])
  })

  it("orders a pending request below a stop in the same block", () => {
    expect(
      typesOf(
        deposited(1, 100n),
        completed(2),
        requested(3, 40n),
        stopped(3, Stall.TailUnfunded),
      ),
    ).toEqual(["Paused", "Withdrawn", "Opened"])
  })

  it("carries what each stop still needed, latest first", () => {
    const rows = rowsOf(
      deposited(1, 100n),
      completed(2),
      requested(3, 40n),
      stopped(4, Stall.TailUnfunded, 25n),
      submitted(5, RungKind.Exit),
      stopped(6, Stall.TailUnfunded, 7n),
    )
    expect(
      rows.flatMap((row) => (row.type === "Paused" ? [row.remainder] : [])),
    ).toEqual([7n, 25n])
  })

  it("places PRIME claims by block, also after the close", () => {
    const rows = toActivityRows(
      [deposited(1, 100n), completed(2), closed(5)],
      [
        { block: 3n, transactionHash: txOf(3), amount: 11n },
        { block: 9n, transactionHash: txOf(9), amount: 12n },
      ],
      NO_PAYOUTS,
    )
    expect(rows.map(({ type }) => type)).toEqual([
      "PrimeClaimed",
      "Closed",
      "PrimeClaimed",
      "Opened",
    ])
    expect(rows[0]).toEqual({
      ...located(9),
      type: "PrimeClaimed",
      amount: 12n,
    })
  })
})
