import { Ladder, Stall } from "@/modules/strategies/multiply/config/abi"

export type MultiplyPositionStatus =
  | "active"
  | "building"
  | "withdrawing"
  | "closing"
  | "paused"

// ILooperPosition.Kind: None means nothing is in flight.
const KIND_NONE = 0

export type MultiplyPositionState = {
  ladder: Ladder
  closing: boolean
  stalled: Stall
  pendingKind: number
  // ms, as the contract stores it
  pendingDeadline: number
}

/** True when a rung is in flight past its deadline: only `resume` moves it on. */
export const isRungExpired = (state: MultiplyPositionState, nowMs: number) =>
  state.pendingKind !== KIND_NONE && nowMs > state.pendingDeadline

// Collapses the contract's ladder × stall × pending states into what users see.
export const getMultiplyPositionStatus = (
  state: MultiplyPositionState,
  nowMs: number,
): MultiplyPositionStatus => {
  if (state.stalled !== Stall.None || isRungExpired(state, nowMs))
    return "paused"
  if (state.ladder === Ladder.None) return "active"
  if (state.ladder === Ladder.Ramp) return "building"
  return state.closing ? "closing" : "withdrawing"
}

/**
 * Ladder progress as a fraction, or null when there is none. A partial withdraw keeps its
 * leverage and the contract doesn't store the starting debt, so it gets no bar.
 */
export const getMultiplyProgress = (
  status: MultiplyPositionStatus,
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

/**
 * The highest progress of the position's current ladder, so a reorg that rewinds a rung
 * doesn't pull the bar back. A new ladder starts from scratch.
 */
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
