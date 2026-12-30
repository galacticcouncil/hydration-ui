import { type Hex, type PublicClient } from "viem"
import { describe, expect, it, vi } from "vitest"

import { readOwnedPositionIds } from "./ownedPositions"

const OWNERS: Hex[] = ["0xAa", "0xbb", "0xAa"]

const fakeEvm = () => {
  const readContract = vi.fn(
    async ({
      functionName,
      args,
    }: {
      functionName: string
      args?: unknown[]
    }) =>
      functionName === "nextId"
        ? BigInt(OWNERS.length + 1)
        : functionName === "balanceOf"
          ? BigInt(
              OWNERS.filter(
                (o) => o.toLowerCase() === String(args![0]).toLowerCase(),
              ).length,
            )
          : OWNERS[Number(args![0]) - 1],
  )
  return { readContract } as unknown as Pick<PublicClient, "readContract"> & {
    readContract: typeof readContract
  }
}

describe("readOwnedPositionIds", () => {
  it("gives the ids the account owns, whatever the address case", async () => {
    expect(await readOwnedPositionIds(fakeEvm(), "0xfa", "0xaA")).toEqual([
      1n,
      3n,
    ])
  })

  it("reads no owners for an account without positions", async () => {
    const evm = fakeEvm()
    expect(await readOwnedPositionIds(evm, "0xfa", "0xcc")).toEqual([])
    expect(
      evm.readContract.mock.calls.map(([{ functionName }]) => functionName),
    ).not.toContain("ownerOf")
  })
})
