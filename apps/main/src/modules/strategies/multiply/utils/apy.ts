import { getToken } from "@galacticcouncil/ui/utils"

import {
  getLoopRewardsProgramApr,
  type PositionRewardsStatus,
} from "@/api/rewardsDistributor.utils"
import {
  type ReserveApy,
  withSupplyIncentive,
} from "@/modules/money-market/apy/effectiveApy"

export const apyColor = (value: number | null | undefined) =>
  getToken(
    !value
      ? "text.high"
      : value > 0
        ? "accents.success.emphasis"
        : "accents.danger.secondary",
  )

/** The program pays its rate on the gross (leveraged) supply. */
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

export const getPositionSupplyApy = <T extends number | null>(
  {
    supplyApy,
    supplyApyWithoutProgram,
  }: { supplyApy: T; supplyApyWithoutProgram: T },
  status: PositionRewardsStatus | undefined,
) => (status?.kind === "notEarning" ? supplyApyWithoutProgram : supplyApy)
