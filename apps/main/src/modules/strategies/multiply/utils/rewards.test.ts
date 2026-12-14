import type {
  ClaimableReward,
  UserReserveIncentives,
} from "@galacticcouncil/money-market/types"
import { decodeFunctionData, parseAbi } from "viem"
import { describe, expect, it } from "vitest"

import { LOOPER_POSITION_ABI } from "@/modules/strategies/multiply/config/abi"
import {
  buildPositionClaimCalls,
  mergeRewards,
  sumRewardsUsd,
} from "@/modules/strategies/multiply/utils/rewards"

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

  it("is empty when nothing is incentivised", () => {
    expect(buildPositionClaimCalls(POSITION, [], WALLET)).toEqual([])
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
