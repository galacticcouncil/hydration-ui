import { Ladder, Stall } from "@/modules/strategies/looper/config/abi"

export type LooperPositionStatus =
  | "active"
  | "building"
  | "withdrawing"
  | "closing"
  | "paused"

// ILooperPosition.Kind: None means nothing is in flight.
const KIND_NONE = 0

export type LooperPositionState = {
  ladder: Ladder
  closing: boolean
  stalled: Stall
  pendingKind: number
  // ms, as the contract stores it
  pendingDeadline: number
}

/** True when a rung is in flight past its deadline: only `resume` moves it on. */
export const isRungExpired = (state: LooperPositionState, nowMs: number) =>
  state.pendingKind !== KIND_NONE && nowMs > state.pendingDeadline

export const getLooperPositionStatus = (
  state: LooperPositionState,
  nowMs: number,
): LooperPositionStatus => {
  if (state.stalled !== Stall.None || isRungExpired(state, nowMs))
    return "paused"
  if (state.ladder === Ladder.None) return "active"
  if (state.ladder === Ladder.Ramp) return "building"
  return state.closing ? "closing" : "withdrawing"
}

/** The contract doesn't store the starting debt, so a partial withdraw has no progress. */
export const getLooperProgress = (
  status: LooperPositionStatus,
  leverage: number,
  targetLeverage: number,
) => {
  if (targetLeverage <= 1) return null
  const climbed = Math.min(
    1,
    Math.max(0, (leverage - 1) / (targetLeverage - 1)),
  )
  if (status === "building") return climbed
  if (status === "closing") return 1 - climbed
  return null
}

const peaks = new Map<string, { ladder: Ladder; peak: number }>()

/** A reorg can rewind a rung. */
export const holdPeakProgress = (
  address: string,
  ladder: Ladder,
  progress: number | null,
) => {
  if (progress === null) {
    if (ladder === Ladder.None) peaks.delete(address)
    return null
  }
  const prev = peaks.get(address)
  const peak =
    prev?.ladder === ladder ? Math.max(prev.peak, progress) : progress
  peaks.set(address, { ladder, peak })
  return peak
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
