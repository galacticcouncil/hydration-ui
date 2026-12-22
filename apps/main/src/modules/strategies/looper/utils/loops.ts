export type RankableLoop = {
  collateralAssetId: string
  maxNetApy: number | null
  unavailable: boolean
  reason?: string | null
}

const byApy = (a: RankableLoop, b: RankableLoop) =>
  (b.maxNetApy ?? -Infinity) - (a.maxNetApy ?? -Infinity)

export const sortDebtLoops = <T extends RankableLoop>(loops: T[]) =>
  [...loops].sort(
    (a, b) => Number(a.unavailable) - Number(b.unavailable) || byApy(a, b),
  )

const commonReason = (loops: RankableLoop[]) => {
  const counts = new Map<string, number>()
  for (const { reason } of loops)
    if (reason) counts.set(reason, (counts.get(reason) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}

export const summarizeCollaterals = <T extends RankableLoop>(loops: T[]) => {
  const byCollateral = new Map<string, T[]>()
  for (const loop of loops) {
    const list = byCollateral.get(loop.collateralAssetId) ?? []
    list.push(loop)
    byCollateral.set(loop.collateralAssetId, list)
  }

  return [...byCollateral.entries()]
    .map(([collateralAssetId, list]) => {
      const valid = list.filter((l) => !l.unavailable).sort(byApy)
      const best = valid[0] ?? null
      return {
        collateralAssetId,
        valid,
        best,
        reason: best ? null : commonReason(list),
      }
    })
    .sort(
      (a, b) =>
        Number(!a.best) - Number(!b.best) ||
        (b.best?.maxNetApy ?? -Infinity) - (a.best?.maxNetApy ?? -Infinity),
    )
}

/** Negative when the swap beats the oracle. */
export const getSwapLossBps = (inValue: number, outValue: number) =>
  inValue > 0 ? (1 - outValue / inValue) * 10_000 : Infinity

export type FillProbe = {
  usd: number
  rampLossBps: number
  unwindLossBps: number
}

export const getFillsUpTo = (probes: FillProbe[], marginBps: number) => {
  const sorted = [...probes].sort((a, b) => a.usd - b.usd)
  let fillsUpTo = 0
  for (const p of sorted) {
    if (p.rampLossBps > marginBps || p.unwindLossBps > marginBps) break
    fillsUpTo = p.usd
  }
  const smallest = sorted[0]
  return {
    fillsUpTo,
    unwindFills: !smallest || smallest.unwindLossBps <= marginBps,
  }
}

export const FILL_MARGIN_BPS = 25

type LoopPair = {
  slug: string
  collateralAssetId: string
  debtAssetId: string
}

export const getLoopsToRestore = (
  positionPairs: LoopPair[],
  listed: LoopPair[],
  isCustom: (pair: LoopPair) => boolean,
) => {
  const seen = new Set(
    listed.map((p) => `${p.collateralAssetId}-${p.debtAssetId}`),
  )
  return positionPairs.flatMap((p) => {
    const key = `${p.collateralAssetId}-${p.debtAssetId}`
    if (!isCustom(p) || seen.has(key)) return []
    seen.add(key)
    return [
      { collateralAssetId: p.collateralAssetId, debtAssetId: p.debtAssetId },
    ]
  })
}

export const canRemoveLoop = (slug: string, positionSlugs: string[]) =>
  !positionSlugs.includes(slug)

type AssetPair = { collateralAssetId: string; debtAssetId: string }

type CollateralSummary = {
  collateralAssetId: string
  valid: { pair: { debtAssetId: string } }[]
}

export const getDefaultDebt = (
  collateralAssetId: string,
  presets: AssetPair[],
  summaries: CollateralSummary[],
) => {
  const valid =
    summaries
      .find((s) => s.collateralAssetId === collateralAssetId)
      ?.valid.map((l) => l.pair.debtAssetId) ?? []
  const preset = presets.find(
    (p) =>
      p.collateralAssetId === collateralAssetId &&
      valid.includes(p.debtAssetId),
  )
  return preset?.debtAssetId ?? valid[0] ?? null
}

export const resolveLoopSelection = ({
  collateral,
  debt,
  presets,
  summaries,
  canBuild,
}: {
  collateral?: string
  debt?: string
  presets: [AssetPair, ...AssetPair[]]
  summaries: CollateralSummary[] | null
  canBuild: (collateralAssetId: string, debtAssetId: string) => boolean
}): AssetPair => {
  const [first] = presets
  const fallback = {
    collateralAssetId: first.collateralAssetId,
    debtAssetId: first.debtAssetId,
  }

  if (!summaries)
    return collateral && debt && canBuild(collateral, debt)
      ? { collateralAssetId: collateral, debtAssetId: debt }
      : fallback

  const summary = collateral
    ? summaries.find((s) => s.collateralAssetId === collateral)
    : undefined
  if (!collateral || !summary?.valid.length) return fallback

  const isValidDebt = summary.valid.some((l) => l.pair.debtAssetId === debt)
  return {
    collateralAssetId: collateral,
    debtAssetId:
      isValidDebt && debt
        ? debt
        : (getDefaultDebt(collateral, presets, summaries) ??
          fallback.debtAssetId),
  }
}

type GroupLoop<P> = {
  pair: P
  maxNetApy: number | null
  maxNetApyLeverage: number
  maxLeverage: number
  supplyApy: number | null
  borrowApy: number | null
  unavailable: boolean
}

/**
 * The best APY comes with its own loop's pair, leverage and rates. With no APY
 * known, they're cleared, so a row never keeps its own unavailable loop's.
 */
export const getGroupBest = <P>(loops: GroupLoop<P>[]) => {
  const open = loops.filter((l) => !l.unavailable)
  if (!open.length) return null
  const best = open.reduce<GroupLoop<P> | null>(
    (a, l) =>
      l.maxNetApy !== null && l.maxNetApy > (a?.maxNetApy ?? -Infinity) ? l : a,
    null,
  )
  const maxLeverage = Math.max(...open.map((l) => l.maxLeverage))
  return {
    pair: best?.pair ?? null,
    maxNetApy: best?.maxNetApy ?? null,
    // as a loop without an APY shows it: at its max
    maxNetApyLeverage: best?.maxNetApyLeverage ?? maxLeverage,
    supplyApy: best?.supplyApy ?? null,
    borrowApy: best?.borrowApy ?? null,
    maxLeverage,
  }
}

const RISK_RANK = { low: 0, medium: 1, high: 2 } as const

type GroupRiskLoop<P> = {
  pair: P
  risk: { level: keyof typeof RISK_RANK; largestFall: number | null } | null
  hf: number
  unavailable: boolean
}

export const getGroupRisk = <P>(loops: GroupRiskLoop<P>[]) => {
  const open = loops.filter((l) => !l.unavailable)
  if (!open.length) return undefined
  if (open.some((l) => !l.risk)) return null
  const risks = open as (GroupRiskLoop<P> & {
    risk: NonNullable<GroupRiskLoop<P>["risk"]>
  })[]
  const level = risks.reduce((a, l) =>
    RISK_RANK[l.risk.level] > RISK_RANK[a.risk.level] ? l : a,
  ).risk.level
  const worst = risks.reduce((a, l) =>
    (l.risk.largestFall ?? -1) > (a.risk.largestFall ?? -1) ? l : a,
  )
  return {
    level,
    largestFall: worst.risk.largestFall,
    worstPair: worst.pair,
    hf: Math.min(...open.map((l) => l.hf)),
  }
}

export const LOOP_KINDS = ["yield", "directional"] as const
export type LoopKind = (typeof LOOP_KINDS)[number]

const STABLECOINS_EMODE = 1

type LoopSide = { assetId: string; eMode: number }

const eModeOf = (side: LoopSide, usdPegged: string[]) =>
  usdPegged.includes(side.assetId) ? STABLECOINS_EMODE : side.eMode

export const isStablecoin = (side: LoopSide, usdPegged: string[]) =>
  eModeOf(side, usdPegged) === STABLECOINS_EMODE

export const getLoopKind = (
  collateral: LoopSide,
  debt: LoopSide,
  usdPegged: string[],
): LoopKind => {
  const c = eModeOf(collateral, usdPegged)
  return c !== 0 && c === eModeOf(debt, usdPegged) ? "yield" : "directional"
}
