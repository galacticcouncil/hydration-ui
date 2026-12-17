const UNIT = 10n ** 18n
export const sharesFor = (value: bigint, active: bigint, supply: bigint) =>
  supply === 0n ? value : active === 0n ? 0n : (value * supply) / active

export const valueOf = (shares: bigint, active: bigint, supply: bigint) =>
  supply === 0n ? shares : (shares * active) / supply

export const hodlarPrice = (active: bigint, supply: bigint) =>
  valueOf(UNIT, active, supply)

export const availableCapacity = (
  cap: bigint,
  active: bigint,
  queued: bigint,
) => (cap > active + queued ? cap - active - queued : 0n)

export const depositLimit = (
  available: bigint,
  decimals: number,
  debt?: bigint,
) =>
  (debt !== undefined && debt < available ? debt : available) /
  10n ** BigInt(18 - decimals)

// Interest accrues while the wallet is open. Allow up to one basis point of drift.
export const minimumShares = (quote: bigint) => quote - quote / 10_000n
