import { ChipProps } from "@galacticcouncil/ui/components"

import { Stall } from "@/modules/strategies/multiply/config/abi"
import { type MultiplyPositionStatus } from "@/modules/strategies/multiply/utils/status"

export const statusVariant: Record<
  MultiplyPositionStatus,
  ChipProps["variant"]
> = {
  active: "green",
  building: "blue",
  withdrawing: "cyan",
  closing: "amber",
  paused: "orange",
}

export const stallKey = (stall: Stall) => {
  const name = Stall[stall]
  return `${name.charAt(0).toLowerCase()}${name.slice(1)}` as
    | "aaveRefused"
    | "intentRejected"
    | "intentTooSmall"
    | "insufficientHeadroom"
    | "tailUnfunded"
    | "returned"
    | "cancelled"
    | "feeBudgetLow"
}
