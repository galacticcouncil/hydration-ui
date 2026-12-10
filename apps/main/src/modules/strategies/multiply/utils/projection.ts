import Big from "big.js"
import { formatUnits, parseUnits } from "viem"

// Mirrors LooperFactory.maxLeverage: min(minHf / (minHf − LT), 1 / (1 − LTV)).
export const getMaxLeverage = ({
  lt,
  ltv,
  minHf,
}: {
  lt: number
  ltv: number
  minHf: number
}) => {
  if (lt <= 0 || ltv <= 0 || lt >= minHf || ltv >= 1) return 0
  return Math.min(minHf / (minHf - lt), 1 / (1 - ltv))
}

// Floors to 0.1×. The epsilon keeps 1.10 / 0.22 (= 4.999…) at 5.0.
export const getSliderMaxLeverage = (maxLeverage: number) =>
  Math.floor(maxLeverage * 10 + 1e-9) / 10

// Mirrors LooperLogic._deployHf: the HF the ramp deploys to.
export const getDeployHealthFactor = (
  lt: number,
  minHf: number,
  leverage: number,
) => Math.max((lt * leverage) / (leverage - 1), minHf)

export type MultiplyProjectionInput = {
  amount: number
  collateralPriceUsd: number
  debtPriceUsd: number
  leverage: number
  lt: number
  minHf: number
  supplyApy: number
  borrowApy: number
}

// On equity: the collateral earns supply on `leverage` of it, the debt costs borrow on the rest.
export const getNetApy = (
  leverage: number,
  supplyApy: number,
  borrowApy: number,
) => leverage * supplyApy - (leverage - 1) * borrowApy

export const projectMultiplyPosition = ({
  amount,
  collateralPriceUsd,
  debtPriceUsd,
  leverage,
  lt,
  minHf,
  supplyApy,
  borrowApy,
}: MultiplyProjectionInput) => {
  const equityUsd = amount * collateralPriceUsd
  const debtUsd = equityUsd * (leverage - 1)
  const healthFactor = getDeployHealthFactor(lt, minHf, leverage)

  return {
    collateral: amount * leverage,
    collateralUsd: equityUsd * leverage,
    debt: debtPriceUsd > 0 ? debtUsd / debtPriceUsd : 0,
    debtUsd,
    healthFactor,
    netApy: getNetApy(leverage, supplyApy, borrowApy),
  }
}

export type LiquidationDisplay =
  | { kind: "depeg"; percent: number }
  | {
      kind: "collateralBelow" | "debtAbove" | "ratioBelow"
      price: number
      percent: number
    }

/**
 * Where HF reaches 1, on the leg that moves: a stable leg's price is held at
 * its peg. `percent` is the move from today; null when nothing can liquidate.
 */
export const getLiquidationDisplay = ({
  healthFactor,
  collateralPriceUsd,
  debtPriceUsd,
  collateralStable,
  debtStable,
}: {
  healthFactor: number
  collateralPriceUsd: number
  debtPriceUsd: number
  collateralStable: boolean
  debtStable: boolean
}): LiquidationDisplay | null => {
  if (!(healthFactor > 0) || !Number.isFinite(healthFactor)) return null
  const drop = (1 - 1 / healthFactor) * 100
  if (collateralStable && debtStable) return { kind: "depeg", percent: drop }
  if (collateralStable)
    return {
      kind: "debtAbove",
      price: debtPriceUsd * healthFactor,
      percent: (healthFactor - 1) * 100,
    }
  if (debtStable)
    return {
      kind: "collateralBelow",
      price: collateralPriceUsd / healthFactor,
      percent: -drop,
    }
  if (!(debtPriceUsd > 0)) return null
  return {
    kind: "ratioBelow",
    price: collateralPriceUsd / debtPriceUsd / healthFactor,
    percent: -drop,
  }
}

const ONE_PERCENT = 0.01

// minIntentDebt / minIntentAToken for `open`: max(2 × ED, 1% of the deposit),
// each in its own leg's base units. The aToken is 1:1 with the collateral.
export const getIntentFloors = ({
  amount,
  collateralDecimals,
  debtDecimals,
  collateralPriceInDebt,
  debtEd,
  aCollateralEd,
}: {
  amount: bigint
  collateralDecimals: number
  debtDecimals: number
  collateralPriceInDebt: number
  debtEd: bigint
  aCollateralEd: bigint
}) => {
  const shareOfDeposit = Big(formatUnits(amount, collateralDecimals)).times(
    ONE_PERCENT,
  )
  const aTokenShare = parseUnits(
    shareOfDeposit.toFixed(collateralDecimals, Big.roundDown),
    collateralDecimals,
  )
  const debtShare = parseUnits(
    shareOfDeposit
      .times(collateralPriceInDebt)
      .toFixed(debtDecimals, Big.roundDown),
    debtDecimals,
  )
  const max = (a: bigint, b: bigint) => (a > b ? a : b)

  return {
    minIntentDebt: max(2n * debtEd, debtShare),
    minIntentAToken: max(2n * aCollateralEd, aTokenShare),
  }
}

// What the ramp's swaps lose against the oracle the position is valued at, in
// collateral; negative when they beat it. `quotedOut` is a router quote for the whole debt volume.
// ponytail: one quote for the full volume; the ramp swaps it in shrinking rungs
// through intents, so price impact is overstated a little on thin pools
export const getEntryCost = ({
  amount,
  debt,
  quotedOut,
  collateralPriceInDebt,
}: {
  amount: number
  debt: number
  quotedOut: number
  collateralPriceInDebt: number
}) => {
  if (amount <= 0 || debt <= 0 || collateralPriceInDebt <= 0)
    return { cost: 0, percent: 0 }
  const cost = debt / collateralPriceInDebt - quotedOut
  return { cost, percent: (cost / amount) * 100 }
}

// A withdraw keeps the leverage, so it repays debt in proportion to the share
// of the net value taken out. `debt` is the position's whole debt.
export const getWithdrawDebtRepay = ({
  amount,
  nav,
  debt,
}: {
  amount: number
  nav: number
  debt: number
}) => (nav > 0 ? debt * Math.min(1, amount / nav) : 0)

// What unwinding loses against the oracle, in collateral: `sold` collateral
// is swapped for `quotedOut` debt, worth `sold * collateralPriceInDebt`.
// Negative when the swap beats the oracle, which then shows up as a gain.
export const getExitCost = ({
  sold,
  quotedOut,
  collateralPriceInDebt,
}: {
  sold: number
  quotedOut: number
  collateralPriceInDebt: number
}) =>
  sold > 0 && collateralPriceInDebt > 0
    ? sold - quotedOut / collateralPriceInDebt
    : 0

/** What is left under a cap, or null when the cap is 0 (uncapped). */
export const getCapRoom = (cap: string, used: string) =>
  Number(cap) > 0 ? Number(cap) - Number(used) : null

/**
 * The largest deposit, in collateral, the market can take at this leverage: the
 * ramp supplies `L·E` of collateral and borrows `(L−1)·E` worth of debt. Rooms
 * are null when uncapped; null overall when nothing caps it.
 */
export const getMaxDeposit = ({
  leverage,
  collateralPriceUsd,
  debtPriceUsd,
  supplyRoom,
  debtRoom,
  ceilingRoomUsd,
}: {
  leverage: number
  collateralPriceUsd: number
  debtPriceUsd: number
  // collateral units
  supplyRoom: number | null
  // debt units
  debtRoom: number | null
  ceilingRoomUsd: number | null
}) => {
  const limits: number[] = []
  if (supplyRoom !== null) limits.push(supplyRoom / leverage)

  const borrowedUsdPerUnit = (leverage - 1) * collateralPriceUsd
  if (borrowedUsdPerUnit > 0) {
    if (debtRoom !== null)
      limits.push((debtRoom * debtPriceUsd) / borrowedUsdPerUnit)
    if (ceilingRoomUsd !== null)
      limits.push(ceilingRoomUsd / borrowedUsdPerUnit)
  }

  return limits.length ? Math.max(0, Math.min(...limits)) : null
}
