import { decodeEventLog, DecodeEventLogReturnType, Hex, Log } from "viem"

import { LOOPER_POSITION_ABI } from "@/modules/strategies/looper/config/abi"

type PositionEventLocation = {
  blockNumber: bigint
  logIndex: number
  transactionHash: Hex
}

export type PositionEvent = DecodeEventLogReturnType<
  typeof LOOPER_POSITION_ABI
> &
  PositionEventLocation

export type PositionEventName = PositionEvent["eventName"]

const decode = (log: Log): PositionEvent | null => {
  const { blockNumber, logIndex, transactionHash } = log
  if (blockNumber === null || logIndex === null || transactionHash === null) {
    return null
  }

  try {
    const decoded = decodeEventLog({
      abi: LOOPER_POSITION_ABI,
      data: log.data,
      topics: log.topics,
    })

    return { ...decoded, blockNumber, logIndex, transactionHash }
  } catch {
    return null
  }
}

const compare = (a: PositionEvent, b: PositionEvent) =>
  a.blockNumber === b.blockNumber
    ? a.logIndex - b.logIndex
    : a.blockNumber < b.blockNumber
      ? -1
      : 1

export const decodePositionEvents = (logs: readonly Log[]): PositionEvent[] =>
  logs
    .map(decode)
    .filter((event) => event !== null)
    .sort(compare)
