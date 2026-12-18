import { valueOf } from "./quote"

export type HodlarFlow = {
  block: bigint
  index: number
  shares: bigint
  value: bigint
  request?: boolean
}

const byPosition = (a: HodlarFlow, b: HodlarFlow) =>
  a.block === b.block ? a.index - b.index : a.block < b.block ? -1 : 1

export const earnedSinceWithdrawal = (
  flows: HodlarFlow[],
  shares: bigint,
  active: bigint,
  supply: bigint,
) => {
  const sorted = [...flows].sort(byPosition)
  const last = sorted.findLastIndex((flow) => flow.request)
  const request = last >= 0 ? sorted[last] : undefined
  const since = sorted.slice(last + 1)
  const kept = since.reduce((left, flow) => left - flow.shares, shares)
  if (kept < 0n || (!request && kept !== 0n)) return null
  const start = request ? (kept * request.value) / request.shares : 0n
  const invested = since.reduce((sum, flow) => sum + flow.value, 0n)
  const earned = valueOf(shares, active, supply) - start - invested
  return { earned: earned > 0n ? earned : 0n, sinceWithdrawal: !!request }
}
