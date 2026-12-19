import {
  getLoopRewardsProgramApr,
  type PositionRewardsStatus,
} from "@/api/rewardsDistributor.utils"
import {
  type ReserveApy,
  withSupplyIncentive,
} from "@/modules/money-market/apy/effectiveApy"

/**
 * Adds the reward program's rate to a loop's collateral supply when the loop
 * itself qualifies, whatever the wallet's own status. The rate applies to the
 * gross (leveraged) supply, like any other supply rate.
 */
export const withLoopProgramIncentive = (
  apy: ReserveApy,
  loop: Parameters<typeof getLoopRewardsProgramApr>[0],
): ReserveApy => {
  const apr = getLoopRewardsProgramApr(loop)

  return apr && loop.latest
    ? withSupplyIncentive(apy, {
        rewardTokenAddress: loop.latest.reward.address,
        incentiveAPR: apr,
      })
    : apy
}

/**
 * A position's supply rate: the loop's, which counts the program when the loop
 * qualifies, unless the program has excluded this position.
 */
export const getPositionSupplyApy = <T extends number | null>(
  {
    supplyApy,
    supplyApyWithoutProgram,
  }: { supplyApy: T; supplyApyWithoutProgram: T },
  status: PositionRewardsStatus | undefined,
) => (status?.kind === "notEarning" ? supplyApyWithoutProgram : supplyApy)
