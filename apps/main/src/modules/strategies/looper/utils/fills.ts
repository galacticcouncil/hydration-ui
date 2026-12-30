import { FILL_MARGIN_BPS } from "@/modules/strategies/looper/utils/loops"

export type LegLosses = { rampLossBps: number; unwindLossBps: number }

export type FillBlock = {
  cause: "size" | "priceGap"
  /** The lowest trade limit that fills, in percent. Null when none does. */
  neededLimit: number | null
}

const worstLossBps = (l: LegLosses) => Math.max(l.rampLossBps, l.unwindLossBps)

/** Rounded up to one decimal, so the fill check passes at the result. */
const getNeededLimit = (lossBps: number, maxLimit: number) => {
  const needed = Math.ceil((lossBps + FILL_MARGIN_BPS) / 10) / 10
  return needed <= maxLimit ? needed : null
}

/** @param maxLimit the highest trade limit the contract takes, in percent */
export const getFillBlock = (
  full: LegLosses,
  probe: LegLosses,
  limitBps: number,
  maxLimit: number,
): FillBlock | null => {
  const marginBps = limitBps - FILL_MARGIN_BPS
  const loss = worstLossBps(full)
  if (loss <= marginBps) return null
  const probeLoss = worstLossBps(probe)
  const isPriceGap = Number.isFinite(probeLoss) && probeLoss > marginBps
  return {
    cause: isPriceGap ? "priceGap" : "size",
    neededLimit: getNeededLimit(loss, maxLimit),
  }
}
