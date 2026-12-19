import Big from "big.js"
import { isNullish } from "remeda"
import { formatUnits } from "viem"

type Reading = number | null | undefined

type BorrowTerms = {
  borrowRate: Reading
  protocolFeeBps: Reading
  mainDiscountBps: Reading
  loopDiscountBps: Reading
}

export type VaultPosition = {
  collateralUsd: number
  suppliedUsd: number
  loopDebtUsd: number
  mainDebtUsd: number
}

// the market quotes a percentage APY, the debt rates are annual fractions
export const primeSupplyApr = (apy: Reading) =>
  isNullish(apy) || !Number.isFinite(apy) || apy <= -100
    ? null
    : Math.expm1(Math.log1p(apy / 100) / 8760) * 8760

const validBps = (bps: Reading): bps is number =>
  !isNullish(bps) && bps >= 0 && bps <= 10_000

/** Net annual rate in percent. Only the vault's share of loop income pays the harvest fee. */
export const positionApr = (
  position: VaultPosition | null | undefined,
  { borrowRate, protocolFeeBps, mainDiscountBps, loopDiscountBps }: BorrowTerms,
  primeApr: Reading,
): number | null => {
  if (
    !position ||
    position.collateralUsd <= 0 ||
    !Object.values(position).every((v) => Number.isFinite(v) && v >= 0) ||
    isNullish(primeApr) ||
    isNullish(borrowRate) ||
    borrowRate < 0 ||
    !validBps(protocolFeeBps) ||
    !validBps(mainDiscountBps) ||
    !validBps(loopDiscountBps)
  )
    return null

  const { collateralUsd, suppliedUsd, loopDebtUsd, mainDebtUsd } = position
  const loopBorrow = borrowRate * (1 - loopDiscountBps / 10_000)
  const loopCarry = suppliedUsd * primeApr - loopDebtUsd * loopBorrow
  const fee = (Math.max(loopCarry, 0) * protocolFeeBps) / 10_000
  const mainBorrow = borrowRate * (1 - mainDiscountBps / 10_000)
  const apr =
    ((loopCarry - fee - mainDebtUsd * mainBorrow) / collateralUsd) * 100
  return Number.isFinite(apr) ? apr : null
}

// model one dollar of collateral at both borrowing targets
export const computeVaultApr = ({
  targetLtv,
  leverage,
  primeSupplyApy,
  ...terms
}: BorrowTerms & {
  targetLtv: Reading
  leverage: Reading
  primeSupplyApy: Reading
}): number | null => {
  if (
    isNullish(targetLtv) ||
    targetLtv < 0 ||
    targetLtv > 1 ||
    isNullish(leverage) ||
    leverage < 1
  )
    return null

  return positionApr(
    {
      collateralUsd: 1,
      suppliedUsd: targetLtv * leverage,
      loopDebtUsd: targetLtv * (leverage - 1),
      mainDebtUsd: targetLtv,
    },
    terms,
    primeSupplyApr(primeSupplyApy),
  )
}

/** Exact completion is independent of a rounded display percentage. */
export const withdrawalComplete = (
  started: boolean,
  repaid: bigint,
  debtShare: bigint,
) => started && repaid >= debtShare

export type WithdrawalState =
  | "cooldown"
  | "pending"
  | "partial"
  | "settled"
  | "claimed"

export const withdrawalState = ({
  active,
  started,
  eligibleAt,
  now,
  complete,
  settledAmount,
}: {
  active: boolean
  started: boolean
  eligibleAt: number
  now: number
  complete: boolean
  settledAmount: number
}): WithdrawalState => {
  if (!active) return "claimed"
  if (!started) return now < eligibleAt ? "cooldown" : "pending"
  if (complete) return "settled"
  return settledAmount > 0 ? "partial" : "pending"
}

/**
 * Price of one vault share. Shares rebase with funded earnings, so the rate
 * stays near 1; unharvested yield is outside both the balance and the rate.
 */
export const sharePrice = (
  underlyingPrice: string | null,
  exchangeRateWad: bigint,
): string | null =>
  underlyingPrice === null
    ? null
    : Big(underlyingPrice).times(formatUnits(exchangeRateWad, 18)).toString()
