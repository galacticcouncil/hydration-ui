export type LegLosses = { rampLossBps: number; unwindLossBps: number }

export type FillBlock =
  | { cause: "size" }
  | { cause: "priceGap"; gapPercent: number }

const worstLossBps = (l: LegLosses) => Math.max(l.rampLossBps, l.unwindLossBps)

export const getFillBlock = (
  full: LegLosses,
  probe: LegLosses,
  marginBps: number,
): FillBlock | null => {
  if (worstLossBps(full) <= marginBps) return null
  const probeLoss = worstLossBps(probe)
  const hasRoute = Number.isFinite(probeLoss)
  if (hasRoute && probeLoss > marginBps)
    return { cause: "priceGap", gapPercent: probeLoss / 100 }
  return { cause: "size" }
}
