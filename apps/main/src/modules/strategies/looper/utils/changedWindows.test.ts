import { describe, expect, it } from "vitest"

import { Ladder, Stall } from "@/modules/strategies/looper/config/abi"
import {
  findChangedWindows,
  MAX_LOG_WINDOW,
  type StatePoint,
} from "@/modules/strategies/looper/utils/changedWindows"

type Change = { block: bigint; principal: bigint }

const chain = (changes: Change[]) => {
  const reads: bigint[] = []
  const at = (block: bigint): StatePoint => {
    const done = changes.filter((change) => change.block <= block)
    return {
      block,
      principal: done.at(-1)?.principal ?? 0n,
      nonce: BigInt(done.length),
      ladder: Ladder.None,
      stalled: Stall.None,
    }
  }
  const read = async (block: bigint) => {
    reads.push(block)
    return at(block)
  }
  return { at, read, reads }
}

const contains = (
  windows: { fromBlock: bigint; toBlock: bigint }[],
  block: bigint,
) => windows.some((w) => w.fromBlock <= block && block <= w.toBlock)

describe("findChangedWindows", () => {
  it("is empty when nothing changed", async () => {
    const { at, read, reads } = chain([{ block: 10n, principal: 5n }])
    expect(await findChangedWindows(at(100n), at(50_000n), read)).toEqual([])
    expect(reads).toEqual([])
  })

  it("is one window, without reads, when the range is already narrow", async () => {
    const { at, read, reads } = chain([{ block: 100n, principal: 5n }])
    expect(await findChangedWindows(at(0n), at(MAX_LOG_WINDOW), read)).toEqual([
      { fromBlock: 1n, toBlock: MAX_LOG_WINDOW },
    ])
    expect(reads).toEqual([])
  })

  it("narrows each change to a window of at most the maximum", async () => {
    const changes = [
      { block: 3_000n, principal: 5n },
      { block: 70_123n, principal: 8n },
      { block: 199_999n, principal: 2n },
    ]
    const { at, read } = chain(changes)
    const windows = await findChangedWindows(at(0n), at(200_000n), read)
    expect(windows.length).toBe(3)
    for (const { fromBlock, toBlock } of windows)
      expect(toBlock - fromBlock + 1n).toBeLessThanOrEqual(MAX_LOG_WINDOW)
    for (const { block } of changes) expect(contains(windows, block)).toBe(true)
  })

  it("finds a deposit and withdrawal that cancel out in the principal", async () => {
    const { at, read } = chain([
      { block: 100n, principal: 5n },
      { block: 40_000n, principal: 9n },
      { block: 41_000n, principal: 5n },
    ])
    const lo = at(10_000n)
    const hi = at(100_000n)
    expect(lo.principal).toBe(hi.principal)
    const windows = await findChangedWindows(lo, hi, read)
    expect(contains(windows, 40_000n)).toBe(true)
    expect(contains(windows, 41_000n)).toBe(true)
  })

  it("finds a ladder that ended or stopped without a new nonce", async () => {
    const { at, read } = chain([{ block: 1n, principal: 5n }])
    const running = { ...at(100n), ladder: Ladder.Ramp }
    const window = [{ fromBlock: 101n, toBlock: 200n }]
    expect(await findChangedWindows(running, at(200n), read)).toEqual(window)
    expect(
      await findChangedWindows(
        running,
        { ...running, block: 200n, stalled: Stall.Cancelled },
        read,
      ),
    ).toEqual(window)
  })

  it("windows start after lo, so a resumed scan skips the cached block", async () => {
    const { at, read } = chain([{ block: 5_000n, principal: 5n }])
    const windows = await findChangedWindows(at(5_000n), at(5_500n), read)
    expect(windows).toEqual([])
    const next = await findChangedWindows(at(4_999n), at(5_000n), read)
    expect(next).toEqual([{ fromBlock: 5_000n, toBlock: 5_000n }])
  })

  it("honours a custom window size", async () => {
    const { at, read } = chain([{ block: 777n, principal: 1n }])
    const windows = await findChangedWindows(at(0n), at(1_000n), read, 100n)
    expect(windows.length).toBe(1)
    expect(windows[0]!.toBlock - windows[0]!.fromBlock).toBeLessThan(100n)
    expect(contains(windows, 777n)).toBe(true)
  })
})
