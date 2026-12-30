type RewardClaim<TTx> = { symbol: string; tx: TTx }

/**
 * One reward that can't be paid, such as an amount under the token's existential
 * deposit, reverts a claim of them all. Then each reward is claimed on its own,
 * without those that fail.
 */
export const selectRewardClaims = async <TTx>({
  all,
  getEach,
  passes,
}: {
  all: TTx
  getEach: () => Promise<RewardClaim<TTx>[]>
  passes: (tx: TTx) => Promise<boolean>
}): Promise<{ txs: TTx[]; skipped: string[] }> => {
  if (await passes(all)) return { txs: [all], skipped: [] }

  const claims = await Promise.all(
    (await getEach()).map(async (claim) => ({
      ...claim,
      isPassing: await passes(claim.tx),
    })),
  )

  return {
    txs: claims.filter((claim) => claim.isPassing).map(({ tx }) => tx),
    skipped: claims
      .filter((claim) => !claim.isPassing)
      .map(({ symbol }) => symbol),
  }
}
