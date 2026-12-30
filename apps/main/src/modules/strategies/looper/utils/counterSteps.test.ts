import { describe, expect, it, vi } from "vitest"

import { findCounterSteps } from "./counterSteps"

const counter = (steps: [block: bigint, amount: bigint][]) => {
  const read = vi.fn(async (block: bigint) => ({
    block,
    value: steps.reduce(
      (sum, [at, amount]) => (at <= block ? sum + amount : sum),
      0n,
    ),
  }))
  return read
}

describe("findCounterSteps", () => {
  it("finds each block the counter grew in, with how much", async () => {
    const read = counter([
      [1_005n, 7n],
      [1_006n, 3n],
      [90_000n, 11n],
    ])
    expect(
      await findCounterSteps(await read(999n), await read(100_000n), read),
    ).toEqual([
      { block: 1_005n, amount: 7n },
      { block: 1_006n, amount: 3n },
      { block: 90_000n, amount: 11n },
    ])
  })

  it("reads nothing more when it didn't grow", async () => {
    const read = counter([[5n, 1n]])
    const [lo, hi] = [await read(10n), await read(1_000_000n)]
    read.mockClear()
    expect(await findCounterSteps(lo, hi, read)).toEqual([])
    expect(read).not.toHaveBeenCalled()
  })

  it("finds a claim in the block right after the start", async () => {
    const read = counter([[11n, 4n]])
    expect(
      await findCounterSteps(await read(10n), await read(11n), read),
    ).toEqual([{ block: 11n, amount: 4n }])
  })

  it("resumes from where it last read", async () => {
    const read = counter([
      [100n, 1n],
      [500n, 2n],
    ])
    expect(
      await findCounterSteps(await read(300n), await read(1_000n), read),
    ).toEqual([{ block: 500n, amount: 2n }])
  })
})
