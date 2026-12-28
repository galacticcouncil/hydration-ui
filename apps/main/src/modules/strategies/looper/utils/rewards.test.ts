import type {
  ClaimableReward,
  MarketDescriptor,
  UserReserveIncentives,
} from "@galacticcouncil/money-market/types"
import { decodeFunctionData, erc20Abi, type Hex, parseAbi } from "viem"
import { describe, expect, it } from "vitest"

import { LOOPER_POSITION_ABI } from "@/modules/strategies/looper/config/abi"
import {
  buildPositionClaimCalls,
  buildPositionPrimeClaimCalls,
  fitsClaimBatch,
  getLooperClaimSummary,
  getPositionRewardsListing,
  isPrimeBlocked,
  mergeRewards,
  sumRewardsUsd,
} from "@/modules/strategies/looper/utils/rewards"

const address = (n: number) =>
  `0x${n.toString(16).padStart(40, "0")}` as `0x${string}`

const CONTROLLER = address(1)
const POSITION = address(2)
const WALLET = address(3)

const side = (token: number, rewards: number[]) => ({
  tokenAddress: address(token),
  incentiveControllerAddress: CONTROLLER,
  rewards: rewards.map((reward) => ({
    rewardTokenAddress: address(reward),
  })) as UserReserveIncentives["supply"]["rewards"],
})

const reward = (
  token: number,
  amount: string,
  amountUsd: string,
): ClaimableReward => ({
  rewardTokenAddress: address(token),
  rewardTokenSymbol: `T${token}`,
  incentiveControllerAddress: CONTROLLER,
  amount,
  amountUsd,
})

describe("buildPositionClaimCalls", () => {
  it("has the position claim its incentivised tokens to the wallet", () => {
    const [call, ...rest] = buildPositionClaimCalls(
      POSITION,
      [
        {
          underlyingAsset: address(10),
          supply: side(11, [20]),
          variableBorrow: side(12, []),
        },
      ],
      WALLET,
    )
    expect(rest).toEqual([])
    expect(call!.to).toBe(POSITION)

    const execute = decodeFunctionData({
      abi: LOOPER_POSITION_ABI,
      data: call!.data,
    })
    expect(execute.functionName).toBe("execute")
    const [target, value, data] = execute.args as [
      string,
      bigint,
      `0x${string}`,
    ]
    expect(target).toBe(CONTROLLER)
    expect(value).toBe(0n)

    expect(
      decodeFunctionData({
        abi: parseAbi([
          "function claimAllRewards(address[] assets, address to)",
        ]),
        data,
      }).args,
    ).toEqual([[address(11)], WALLET])
  })
})

describe("mergeRewards", () => {
  it("adds up the same token across positions", () => {
    const rewards = [
      reward(20, "0.1", "1.5"),
      reward(21, "3", "3"),
      reward(20, "0.2", "3"),
    ]
    expect(mergeRewards(rewards)).toEqual([
      reward(20, "0.3", "4.5"),
      reward(21, "3", "3"),
    ])
    expect(sumRewardsUsd(rewards)).toBe("7.5")
  })
})

describe("buildPositionPrimeClaimCalls", () => {
  const DISTRIBUTOR = address(4)
  const PRIME = address(5)
  const PROOF = [`0x${"ab".repeat(32)}`] as Hex[]
  const ED = 9_901n

  const build = (amounts: {
    owed: bigint
    heldInPosition?: bigint
    ownerPrimeBalance?: bigint
    isBlocked?: boolean
  }) =>
    buildPositionPrimeClaimCalls({
      position: POSITION,
      owner: WALLET,
      distributor: DISTRIBUTOR,
      prime: PRIME,
      claimable: 50_000n,
      proof: PROOF,
      heldInPosition: 0n,
      ownerPrimeBalance: 0n,
      existentialDeposit: ED,
      isBlocked: false,
      ...amounts,
    })

  const claimArgs = (call: { to: Hex; data: Hex }) => {
    expect(call.to).toBe(DISTRIBUTOR)
    const decoded = decodeFunctionData({
      abi: parseAbi([
        "function claim(address account, address reward, uint256 claimable, bytes32[] proof)",
      ]),
      data: call.data,
    })
    return decoded.args
  }

  const forwarded = (call: { to: Hex; data: Hex }) => {
    expect(call.to).toBe(POSITION)
    const execute = decodeFunctionData({
      abi: LOOPER_POSITION_ABI,
      data: call.data,
    })
    expect(execute.functionName).toBe("execute")
    const [target, value, data] = execute.args as [string, bigint, Hex]
    expect(target).toBe(PRIME)
    expect(value).toBe(0n)
    const transfer = decodeFunctionData({ abi: erc20Abi, data })
    expect(transfer.functionName).toBe("transfer")
    expect(transfer.args![0]).toBe(WALLET)
    return transfer.args![1]
  }

  it("claims to the position, then forwards held and owed PRIME to the owner", () => {
    const calls = build({ owed: 20_000n, heldInPosition: 3_000n })
    expect(calls).toHaveLength(2)
    expect(claimArgs(calls[0]!)).toEqual([POSITION, PRIME, 50_000n, PROOF])
    expect(forwarded(calls[1]!)).toBe(23_000n)
  })

  it("only forwards what the position holds when nothing is owed", () => {
    const calls = build({ owed: 0n, heldInPosition: 12_000n })
    expect(calls).toHaveLength(1)
    expect(forwarded(calls[0]!)).toBe(12_000n)
  })

  it("is empty for a loop of PRIME itself, whose transfer would fail the batch", () => {
    const isBlocked = isPrimeBlocked(PRIME, {
      collateral: address(6),
      debt: PRIME,
    })
    expect(build({ owed: 20_000n, heldInPosition: 3_000n, isBlocked })).toEqual(
      [],
    )
  })

  it("is empty when nothing is owed or held", () => {
    expect(build({ owed: 0n })).toEqual([])
  })

  it("skips a claim below the existential deposit into an empty position", () => {
    expect(build({ owed: 9_900n, ownerPrimeBalance: 1n })).toEqual([])
  })

  it("claims below the existential deposit when the position already holds PRIME", () => {
    const calls = build({
      owed: 100n,
      heldInPosition: 1n,
      ownerPrimeBalance: 1n,
    })
    expect(calls).toHaveLength(2)
    expect(forwarded(calls[1]!)).toBe(101n)
  })

  it("leaves PRIME below the existential deposit in the position when the owner holds none", () => {
    const calls = build({ owed: 100n, heldInPosition: 1n })
    expect(calls).toHaveLength(1)
    expect(claimArgs(calls[0]!)[0]).toBe(POSITION)
  })
})

describe("fitsClaimBatch", () => {
  const call = (gas?: bigint) => ({
    to: POSITION,
    data: "0x" as Hex,
    abi: [],
    gas,
  })
  const calls = (count: number, gas?: bigint) =>
    Array.from({ length: count }, () => call(gas))

  it("takes a claim while the batch stays within 8 calls", () => {
    expect(fitsClaimBatch(calls(5, 1_000_000n), calls(3, 1_000_000n))).toBe(
      true,
    )
    expect(fitsClaimBatch(calls(6, 1_000_000n), calls(3, 1_000_000n))).toBe(
      false,
    )
  })

  it("refuses a claim that takes the summed gas over 12M", () => {
    expect(fitsClaimBatch(calls(4, 2_500_000n), calls(1, 2_000_000n))).toBe(
      true,
    )
    expect(fitsClaimBatch(calls(4, 2_500_000n), calls(1, 2_000_001n))).toBe(
      false,
    )
  })

  it("counts a call without its own gas at the batch's 2M default", () => {
    expect(fitsClaimBatch(calls(5, 2_000_000n), calls(1))).toBe(true)
    expect(
      fitsClaimBatch(calls(5, 2_000_000n), calls(1, 1n).concat(call())),
    ).toBe(false)
  })
})

describe("getPositionRewardsListing", () => {
  it("claims a position whose PRIME and GDOT together pass the minimum", () => {
    expect(
      getPositionRewardsListing({
        rewardsUsd: "0.006",
        primeUsd: "0.005",
        hasPendingPrime: false,
      }),
    ).toEqual({ usd: 0.011, isClaimable: true, isListed: true })
  })

  it("leaves out a position with only dust", () => {
    expect(
      getPositionRewardsListing({
        rewardsUsd: "0.004",
        primeUsd: "0.005",
        hasPendingPrime: false,
      }),
    ).toEqual({ usd: 0.009, isClaimable: false, isListed: false })
  })

  it("lists a position with PRIME on its way, with nothing to claim yet", () => {
    expect(
      getPositionRewardsListing({
        rewardsUsd: "0",
        primeUsd: "0",
        hasPendingPrime: true,
      }),
    ).toEqual({ usd: 0, isClaimable: false, isListed: true })
  })
})

describe("getLooperClaimSummary", () => {
  const MARKET = {
    market: "hydration_v3",
    marketTitle: "Hydration",
    addresses: { HOLLAR_TOKEN: address(99) },
  } as unknown as MarketDescriptor

  const primeOf = (forward: bigint, forwardUsd: string, pending = 0n) => ({
    forward,
    forwardUsd,
    pending,
    owed: forward,
    isBlocked: false,
  })

  const position = ({
    rewards = [],
    usd,
    isClaimable = true,
    prime,
  }: {
    rewards?: ClaimableReward[]
    usd: number
    isClaimable?: boolean
    prime?: ReturnType<typeof primeOf>
  }) => ({ rewards, usd, isClaimable, prime })

  it("merges GDOT of the same token across claimable positions", () => {
    const first = position({
      rewards: [reward(20, "0.1", "1.5"), reward(21, "3", "3")],
      usd: 4.5,
    })
    const second = position({ rewards: [reward(20, "0.2", "3")], usd: 3 })

    const summary = getLooperClaimSummary({
      positions: [first, second],
      prime: undefined,
      market: MARKET,
    })

    expect(summary.claimable).toEqual([first, second])
    expect(summary.rows).toEqual([
      { assetId: "20", symbol: "T20", amount: "0.3", amountUsd: "4.5" },
      { assetId: "21", symbol: "T21", amount: "3", amountUsd: "3" },
    ])
    expect(summary.claimableUsd).toBe(7.5)
    expect(summary.primePending).toBe(0n)
  })

  const PRIME = { id: "1000", symbol: "PRIME", decimals: 12 }

  it("adds forwarded PRIME as its own row", () => {
    const summary = getLooperClaimSummary({
      positions: [
        position({
          rewards: [reward(20, "0.1", "1.5")],
          usd: 1.53,
          prime: primeOf(1_500_000_000_000n, "0.03"),
        }),
        position({ usd: 0.02, prime: primeOf(500_000_000_000n, "0.02") }),
      ],
      prime: PRIME,
      market: MARKET,
    })

    expect(summary.rows).toEqual([
      { assetId: "20", symbol: "T20", amount: "0.1", amountUsd: "1.5" },
      { assetId: "1000", symbol: "PRIME", amount: "2", amountUsd: "0.05" },
    ])
    expect(summary.claimableUsd).toBe(1.55)
  })

  it("leaves out the PRIME row when nothing is forwarded", () => {
    const summary = getLooperClaimSummary({
      positions: [
        position({
          rewards: [reward(20, "0.1", "1.5")],
          usd: 1.5,
          prime: primeOf(0n, "0"),
        }),
      ],
      prime: PRIME,
      market: MARKET,
    })

    expect(summary.rows).toEqual([
      { assetId: "20", symbol: "T20", amount: "0.1", amountUsd: "1.5" },
    ])
  })

  it("counts a position that can't be claimed only in pending PRIME", () => {
    const claimable = position({
      rewards: [reward(20, "0.1", "1.5")],
      usd: 1.5,
      prime: primeOf(0n, "0", 2_000_000_000_000n),
    })
    const accruing = position({
      rewards: [reward(20, "0.0001", "0.004")],
      usd: 0.004,
      isClaimable: false,
      prime: primeOf(0n, "0", 3_000_000_000_000n),
    })

    const summary = getLooperClaimSummary({
      positions: [claimable, accruing],
      prime: PRIME,
      market: MARKET,
    })

    expect(summary.claimable).toEqual([claimable])
    expect(summary.rows).toEqual([
      { assetId: "20", symbol: "T20", amount: "0.1", amountUsd: "1.5" },
    ])
    expect(summary.claimableUsd).toBe(1.5)
    expect(summary.primePending).toBe(5_000_000_000_000n)
  })

  it("has no rows and a zero total when nothing can be claimed", () => {
    const summary = getLooperClaimSummary({
      positions: [
        position({
          rewards: [reward(20, "0.0001", "0.004")],
          usd: 0.004,
          isClaimable: false,
          prime: primeOf(0n, "0", 1_000_000_000_000n),
        }),
      ],
      prime: PRIME,
      market: MARKET,
    })

    expect(summary).toEqual({
      claimable: [],
      rows: [],
      claimableUsd: 0,
      primePending: 1_000_000_000_000n,
      hasBlockedPrime: false,
    })
  })

  it("tells of PRIME that its position can't pass on", () => {
    const summaryOf = (owed: bigint, pending = 0n) =>
      getLooperClaimSummary({
        positions: [
          position({
            usd: 1.5,
            rewards: [reward(20, "0.1", "1.5")],
            prime: { ...primeOf(0n, "0", pending), owed, isBlocked: true },
          }),
        ],
        prime: PRIME,
        market: MARKET,
      })

    expect(summaryOf(5n)).toMatchObject({
      hasBlockedPrime: true,
      rows: [{ symbol: "T20" }],
    })
    expect(summaryOf(0n, 5n).hasBlockedPrime).toBe(true)
    expect(summaryOf(0n).hasBlockedPrime).toBe(false)
  })
})
