import { type Hex, hexToBytes, pad } from "viem"
import { describe, expect, it } from "vitest"

import { findLogExtrinsic } from "./logExtrinsic"

const address = (n: number) => pad(`0x${n.toString(16)}`, { size: 20 })

const POSITION = address(0xabc)
const DISTRIBUTOR = address(0xd1)
const TOPIC = pad("0x1")

const log = (
  contract: Hex,
  data: Hex = "0x01",
  topics: [Hex, ...Hex[]] = [TOPIC],
) => ({ address: contract, topics, data })

const event = (
  { address, topics, data }: ReturnType<typeof log>,
  phase: { type: string; value?: number },
) => ({
  phase,
  event: {
    type: "EVM",
    value: {
      type: "Log",
      value: { log: { address, topics, data: hexToBytes(data) } },
    },
  },
})

const extrinsic = (value: number) => ({ type: "ApplyExtrinsic", value })

describe("findLogExtrinsic", () => {
  it("finds the extrinsic of the position's log, not of another contract's", () => {
    const other = log(address(0xe))
    const own = log(POSITION)
    expect(
      findLogExtrinsic(
        [other, own],
        [event(other, extrinsic(1)), event(own, extrinsic(3))],
        POSITION,
      ),
    ).toBe(3)
  })

  it("tells two logs of the position apart by their data", () => {
    expect(
      findLogExtrinsic(
        [log(POSITION, "0x02")],
        [
          event(log(POSITION, "0x01"), extrinsic(1)),
          event(log(POSITION, "0x02"), extrinsic(2)),
        ],
        POSITION,
      ),
    ).toBe(2)
  })

  it("matches a claim, which only names the position in a topic", () => {
    const claim = log(DISTRIBUTOR, "0x05", [TOPIC, pad(POSITION)])
    expect(
      findLogExtrinsic([claim], [event(claim, extrinsic(4))], POSITION),
    ).toBe(4)
  })

  it("skips a transfer to the position that has no EVM event", () => {
    const transfer = log(address(0xe), "0x05", [TOPIC, pad(POSITION)])
    const own = log(POSITION)
    expect(
      findLogExtrinsic([transfer, own], [event(own, extrinsic(3))], POSITION),
    ).toBe(3)
  })

  it("is null for a log from a block hook, and when nothing matches", () => {
    const own = log(POSITION)
    expect(
      findLogExtrinsic(
        [own],
        [event(own, { type: "Initialization" })],
        POSITION,
      ),
    ).toBeNull()
    expect(findLogExtrinsic([own], [], POSITION)).toBeNull()
    expect(findLogExtrinsic([], [], POSITION)).toBeNull()
  })
})
