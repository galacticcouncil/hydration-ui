import {
  encodeAbiParameters,
  encodeEventTopics,
  type Hex,
  type Log,
  pad,
} from "viem"
import { describe, expect, it } from "vitest"

import {
  AAVE_WITHDRAW_EVENT,
  ERC20_TRANSFER_EVENT,
} from "@/modules/strategies/looper/config/abi"

import { getClosePayout } from "./closePayout"

const address = (n: number) => pad(`0x${n.toString(16)}`, { size: 20 })

const POOL = address(0xb001)
const POSITION = address(0xabc)
const OWNER = address(0x40de)
const COLLATERAL = address(0xc0)
const A_COLLATERAL = address(0xac0)
const DEBT = address(0xd0)
const HDX = address(0xfee)

const log = (contract: Hex, topics: Hex[], data: Hex): Log => ({
  address: contract,
  topics: topics as Log["topics"],
  data,
  blockNumber: 1n,
  blockHash: pad("0x1", { size: 32 }),
  logIndex: 0,
  transactionHash: pad("0x2", { size: 32 }),
  transactionIndex: 0,
  removed: false,
})

const withdraw = (user: Hex, to: Hex, amount: bigint, pool = POOL) =>
  log(
    pool,
    encodeEventTopics({
      abi: [AAVE_WITHDRAW_EVENT],
      args: { reserve: COLLATERAL, user, to },
    }) as Hex[],
    encodeAbiParameters([{ type: "uint256" }], [amount]),
  )

const transfer = (token: Hex, from: Hex, to: Hex, value: bigint) =>
  log(
    token,
    encodeEventTopics({
      abi: [ERC20_TRANSFER_EVENT],
      args: { from, to },
    }) as Hex[],
    encodeAbiParameters([{ type: "uint256" }], [value]),
  )

const parties = {
  pool: POOL,
  position: POSITION,
  collateral: COLLATERAL,
  debt: DEBT,
}

describe("getClosePayout", () => {
  it("splits what the position paid its owner by asset", () => {
    const payout = getClosePayout(
      [
        transfer(DEBT, POSITION, address(0xa70c), 400n),
        transfer(A_COLLATERAL, POSITION, address(0), 97n),
        withdraw(POSITION, OWNER, 97n),
        transfer(COLLATERAL, A_COLLATERAL, OWNER, 97n),
        transfer(DEBT, POSITION, OWNER, 3n),
        transfer(DEBT, POSITION, OWNER, 2n),
        transfer(COLLATERAL, POSITION, OWNER, 30n),
        transfer(HDX, POSITION, OWNER, 60n),
      ],
      parties,
    )
    expect(payout).toEqual({
      owner: expect.stringMatching(new RegExp(OWNER.slice(2), "i")),
      collateral: 97n,
      debt: 5n,
      looseCollateral: 30n,
      refunds: [{ token: HDX, amount: 60n }],
    })
  })

  it("has nothing left over when the close paid only collateral", () => {
    expect(
      getClosePayout([withdraw(POSITION, OWNER, 97n)], parties),
    ).toMatchObject({
      collateral: 97n,
      debt: 0n,
      looseCollateral: 0n,
      refunds: [],
    })
  })

  it("ignores transfers to anyone but whom the pool paid", () => {
    expect(
      getClosePayout(
        [
          withdraw(POSITION, OWNER, 97n),
          transfer(DEBT, POSITION, address(0xe15e), 5n),
          transfer(DEBT, address(0xe15e), OWNER, 5n),
        ],
        parties,
      ).debt,
    ).toBe(0n)
  })

  it("can't be read, rather than counting as zero, without the position's withdrawal", () => {
    const read = (logs: Log[]) => () => getClosePayout(logs, parties)
    expect(read([transfer(DEBT, POSITION, OWNER, 5n)])).toThrow("wasn't found")
    expect(read([withdraw(address(0xe15e), OWNER, 97n)])).toThrow(
      "wasn't found",
    )
    expect(read([withdraw(POSITION, OWNER, 97n, address(0xb002))])).toThrow(
      "wasn't found",
    )
  })
})
