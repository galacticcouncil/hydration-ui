export type RankableLoop = {
  collateralAssetId: string
  maxNetApy: number | null
  unavailable: boolean
  reason?: string | null
}

const byApy = (a: RankableLoop, b: RankableLoop) =>
  (b.maxNetApy ?? -Infinity) - (a.maxNetApy ?? -Infinity)

/** The wizard's borrow step: available loops by max net APY, unavailable ones last. */
export const sortDebtLoops = <T extends RankableLoop>(loops: T[]) =>
  [...loops].sort(
    (a, b) => Number(a.unavailable) - Number(b.unavailable) || byApy(a, b),
  )

// The reason most of a collateral's loops are blocked by; collateral-side
// limits (no withdrawable liquidity, supply cap) block every loop alike.
const commonReason = (loops: RankableLoop[]) => {
  const counts = new Map<string, number>()
  for (const { reason } of loops)
    if (reason) counts.set(reason, (counts.get(reason) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}

/**
 * One row per collateral for the wizard's first step: its best APY, how many
 * loops it can open and, with none, why; collaterals with no valid loop last.
 */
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

/** Swap loss in bps against oracle values; negative when the swap beats the oracle. */
export const getSwapLossBps = (inValue: number, outValue: number) =>
  inValue > 0 ? (1 - outValue / inValue) * 10_000 : Infinity

export type FillProbe = {
  usd: number
  rampLossBps: number
  unwindLossBps: number
}

/**
 * The largest probed rung size that fills both ways within the margin, with
 * every smaller size filling too; 0 when even the smallest fails one way.
 * `unwindFills` is false when the unwind fails at the smallest size.
 */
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

/** How far below the swap's slippage a quote has to stay to count as filling. */
export const FILL_MARGIN_BPS = 25

type LoopPair = {
  slug: string
  collateralAssetId: string
  debtAssetId: string
}

/**
 * Custom loops the user holds a position on but that aren't in the list
 * (opened on another device, or removed), so they can be put back.
 */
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

/** A loop can only be removed from the list while no position is open on it. */
export const canRemoveLoop = (slug: string, positionSlugs: string[]) =>
  !positionSlugs.includes(slug)

type AssetPair = { collateralAssetId: string; debtAssetId: string }

type CollateralSummary = {
  collateralAssetId: string
  valid: { pair: { debtAssetId: string } }[]
}

/**
 * The debt a collateral starts with: the preset's when a preset has that
 * collateral and its debt is valid, else the highest-APY valid debt.
 */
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

/**
 * The selected pair from `?collateral=&debt=`; falls back to the first preset.
 * `summaries` is null while loop options load: the URL pair is kept then if
 * it can be built.
 */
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

/**
 * A group's headline figures: its best APY and its best leverage among the
 * loops that can open, each taken on its own; null when none can open.
 */
export const getGroupBest = (
  loops: {
    maxNetApy: number | null
    maxLeverage: number
    unavailable: boolean
  }[],
) => {
  const open = loops.filter((l) => !l.unavailable)
  if (!open.length) return null
  const apys = open.flatMap((l) => (l.maxNetApy === null ? [] : [l.maxNetApy]))
  return {
    maxNetApy: apys.length ? Math.max(...apys) : null,
    maxLeverage: Math.max(...open.map((l) => l.maxLeverage)),
  }
}

const RISK_RANK = { low: 0, medium: 1, high: 2 } as const

type GroupRiskLoop<P> = {
  pair: P
  risk: { level: keyof typeof RISK_RANK; largestFall: number | null } | null
  hf: number
  unavailable: boolean
}

/**
 * A group's risk across the loops that can open: the worst level, the largest
 * fall and its pair, and the lowest health factor (the max-leverage one).
 * Null while any risk loads, undefined when no loop can open.
 */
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

const STABLECOINS_EMODE = 1

type LoopSide = { assetId: string; eMode: number }

const eModeOf = (side: LoopSide, usdPegged: string[]) =>
  usdPegged.includes(side.assetId) ? STABLECOINS_EMODE : side.eMode

/** Yield when both sides share a non-zero eMode category, else a directional trade. */
export const getLoopKind = (
  collateral: LoopSide,
  debt: LoopSide,
  usdPegged: string[],
): "yield" | "directional" => {
  const c = eModeOf(collateral, usdPegged)
  return c !== 0 && c === eModeOf(debt, usdPegged) ? "yield" : "directional"
}
