import { type Hex, isAddressEqual, type Log, pad, toHex } from "viem"

type EvmLog = Pick<Log, "address" | "topics" | "data">

type BlockEvent = {
  readonly phase: { readonly type: string; readonly value?: number }
  readonly event: {
    readonly type: string
    readonly value: { readonly type: string; readonly value?: unknown }
  }
}

type EvmLogEvent = { log: { address: Hex; topics: Hex[]; data: Uint8Array } }

const isAbout = ({ address, topics }: EvmLog, position: Hex) =>
  isAddressEqual(address, position) ||
  topics.some((topic) => topic === pad(position).toLowerCase())

/**
 * The node files these logs under EVM transactions the explorer doesn't know, so a
 * link needs the extrinsic's index. Null when a block hook emitted them.
 */
export const findLogExtrinsic = (
  logs: readonly EvmLog[],
  events: readonly BlockEvent[],
  position: Hex,
): number | null => {
  // the node also adds token transfers that no EVM event stands for
  const own = logs.filter((log) => isAbout(log, position))
  const emitted = events.find(({ event }) => {
    if (event.type !== "EVM" || event.value.type !== "Log") return false
    const { address, topics, data } = (event.value.value as EvmLogEvent).log
    return own.some(
      (log) =>
        isAddressEqual(address, log.address) &&
        topics.join() === log.topics.join() &&
        toHex(data) === log.data,
    )
  })
  return emitted?.phase.type === "ApplyExtrinsic"
    ? (emitted.phase.value ?? null)
    : null
}
