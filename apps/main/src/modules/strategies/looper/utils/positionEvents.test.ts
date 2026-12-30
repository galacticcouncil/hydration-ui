import {
  ContractEventName,
  encodeAbiParameters,
  encodeEventTopics,
  getAbiItem,
  Hex,
  Log,
  maxUint256,
  pad,
  toHex,
} from "viem"
import { describe, expect, it } from "vitest"

import {
  LOOPER_POSITION_ABI,
  RungKind,
  Stall,
} from "@/modules/strategies/looper/config/abi"
import { decodePositionEvents } from "@/modules/strategies/looper/utils/positionEvents"

type EventName = ContractEventName<typeof LOOPER_POSITION_ABI>

const POSITION = "0x1111111111111111111111111111111111111111"

const toLog = (
  eventName: EventName,
  values: readonly unknown[],
  blockNumber: bigint | null = 100n,
  logIndex = 0,
): Log => {
  const item = getAbiItem({ abi: LOOPER_POSITION_ABI, name: eventName })
  return {
    address: POSITION,
    topics: encodeEventTopics({
      abi: LOOPER_POSITION_ABI,
      eventName,
    }) as [Hex],
    data: encodeAbiParameters(item.inputs, values as never),
    blockNumber,
    blockHash: blockNumber === null ? null : pad(toHex(blockNumber)),
    logIndex: blockNumber === null ? null : logIndex,
    transactionHash: blockNumber === null ? null : pad(toHex(logIndex)),
    transactionIndex: blockNumber === null ? null : 0,
    removed: false,
  } as Log
}

const decodeOne = (eventName: EventName, values: readonly unknown[]) => {
  const [event] = decodePositionEvents([toLog(eventName, values)])
  return { eventName: event?.eventName, args: event?.args }
}

describe("decodePositionEvents", () => {
  it.each([
    ["Deposited", [5n], { amount: 5n }],
    [
      "RungSubmitted",
      [RungKind.Entry, 7n, 100n, 98n],
      { kind: RungKind.Entry, nonce: 7n, amountIn: 100n, minOut: 98n },
    ],
    [
      "RungFilled",
      [RungKind.Exit, 8n, 99n],
      { kind: RungKind.Exit, nonce: 8n, amountOut: 99n },
    ],
    ["RungReturned", [RungKind.Entry, 9n], { kind: RungKind.Entry, nonce: 9n }],
    ["LadderCompleted", [3n * 10n ** 18n], { leverage: 3n * 10n ** 18n }],
    [
      "LadderStopped",
      [Stall.IntentRejected, 42n],
      { reason: Stall.IntentRejected, remainder: 42n },
    ],
    ["WithdrawRequested", [maxUint256], { amount: maxUint256 }],
    ["Withdrawn", [10n, 9n], { requested: 10n, paid: 9n }],
  ] as const)("decodes %s", (eventName, values, args) => {
    expect(decodeOne(eventName, values)).toEqual({ eventName, args })
  })

  it.each(["Closed", "Cancelled"] as const)(
    "decodes %s with no args",
    (eventName) => {
      expect(decodeOne(eventName, []).eventName).toBe(eventName)
    },
  )

  it("keeps the log's block, index and tx hash", () => {
    const [event] = decodePositionEvents([toLog("Deposited", [1n], 12n, 3)])
    expect(event).toMatchObject({
      blockNumber: 12n,
      logIndex: 3,
      transactionHash: pad(toHex(3)),
    })
  })

  it("sorts by block, then log index", () => {
    const events = decodePositionEvents([
      toLog("Closed", [], 20n, 0),
      toLog("Withdrawn", [1n, 1n], 10n, 5),
      toLog("Deposited", [1n], 10n, 2),
      toLog("LadderCompleted", [1n], 9n, 7),
    ])
    expect(events.map((e) => [e.blockNumber, e.logIndex])).toEqual([
      [9n, 7],
      [10n, 2],
      [10n, 5],
      [20n, 0],
    ])
  })

  it("drops unknown topics and pending logs", () => {
    const unknown: Log = {
      ...toLog("Deposited", [1n]),
      topics: [pad("0xdead")],
    }
    const events = decodePositionEvents([
      unknown,
      toLog("Deposited", [1n], null),
      toLog("Closed", [], 5n),
    ])
    expect(events.map((e) => e.eventName)).toEqual(["Closed"])
  })
})
