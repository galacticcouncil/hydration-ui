import { isNullish } from "remeda"

/**
 * Steady-state loop leverage implied by the HF target: each loop iteration
 * borrows LT/targetHf of the previous one, so the geometric series converges
 * at 1/(1 − LT/targetHf).
 */
export const targetLoopLeverage = (
  targetHf: number | null | undefined,
  primeLtBps: number | null | undefined,
): number | null => {
  if (isNullish(targetHf) || isNullish(primeLtBps)) return null
  if (targetHf <= 0 || primeLtBps <= 0) return null
  const ratio = primeLtBps / 1e4 / targetHf
  if (ratio >= 1) return null
  return 1 / (1 - ratio)
}

/**
 * Estimate continuous compounding of the net rate. Percent in, percent out.
 */
export const toApy = (aprPct: number | null): number | null => {
  if (aprPct === null) return null
  const apy = Math.expm1(aprPct / 100) * 100
  return Number.isFinite(apy) ? apy : null
}

/** synth·LT covers the Main debt exactly (CompoundLogic mints debt/synthLt). */
const SYNTH_PER_DEBT = 1 / 0.98

/**
 * Main borrowing progress only. The loop may still be deploying.
 * The Main account's totalCollateralBase includes the synthetic, stripped
 * via its known debt ratio before applying the target LTV.
 */
export const borrowDeployedFraction = ({
  mainCollUsd,
  mainDebtUsd,
  targetLtv,
}: {
  mainCollUsd: number | null | undefined
  mainDebtUsd: number | null | undefined
  targetLtv: number | null | undefined
}): number | null => {
  if (
    isNullish(mainCollUsd) ||
    isNullish(mainDebtUsd) ||
    isNullish(targetLtv) ||
    targetLtv <= 0 ||
    mainDebtUsd < 0
  ) {
    return null
  }
  const realColl = mainCollUsd - mainDebtUsd * SYNTH_PER_DEBT
  if (realColl <= 0) return null
  return Math.min(mainDebtUsd / (realColl * targetLtv), 1)
}
