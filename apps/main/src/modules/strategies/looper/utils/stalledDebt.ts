import { Stall } from "@/modules/strategies/looper/config/abi"

// LooperLogic.EMERGENCY_FLOOR: an unwind sells nothing at or below it
const MIN_UNWIND_HEALTH_FACTOR = 1.01
// covers the slippage and the health factor the contract keeps on each swap
const SWAP_SURPLUS = 1.1
// interest accrues until Resume
const DEBT_SURPLUS = 1.01
// for a rounded amount and the interest since; within DEBT_SURPLUS
const RECEIVED_TOLERANCE = 0.005

/** The unwind stops that sending the debt asset to the position gets moving again. */
export const isDebtStall = (stall: Stall) =>
  stall === Stall.TailUnfunded || stall === Stall.InsufficientHeadroom

type StallTopUpInput = {
  debtAmount: number
  healthFactor: number
  // the position's smallest swaps, each in its own asset
  minIntentDebt: number
  minIntentAToken: number
  collateralPriceUsd: number
  debtPriceUsd: number
  // of the debt asset; such a stop leaves none, so all of it was sent since
  received: number
}

/**
 * In the debt asset. Resume repays debt with it, which frees enough collateral for
 * the next swap; from there the unwind mostly funds itself. 0 once it has arrived.
 */
export const getStallTopUp = ({
  debtAmount,
  healthFactor,
  minIntentDebt,
  minIntentAToken,
  collateralPriceUsd,
  debtPriceUsd,
  received,
}: StallTopUpInput) => {
  const priceInDebt = debtPriceUsd > 0 ? collateralPriceUsd / debtPriceUsd : 0
  const minSwap = Math.max(minIntentDebt, minIntentAToken * priceInDebt)
  const headroom =
    debtAmount * Math.max(0, 1 - healthFactor / MIN_UNWIND_HEALTH_FACTOR)
  const needed = Math.min(
    headroom + minSwap * SWAP_SURPLUS,
    debtAmount * DEBT_SURPLUS,
  )
  return received >= needed * (1 - RECEIVED_TOLERANCE) ? 0 : needed - received
}
