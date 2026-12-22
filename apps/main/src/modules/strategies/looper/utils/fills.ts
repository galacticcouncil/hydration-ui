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
  // no route at all is not a price gap
  if (probeLoss > marginBps && Number.isFinite(probeLoss))
    return { cause: "priceGap", gapPercent: probeLoss / 100 }
  return { cause: "size" }
}
