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

// The epsilon keeps 1.10 / 0.22 (= 4.999…) at 5.0.
export const getSliderMaxLeverage = (maxLeverage: number) =>
  Math.floor(maxLeverage * 10 + 1e-9) / 10

// Mirrors LooperLogic._deployHf: the HF the ramp deploys to.
export const getDeployHealthFactor = (
  lt: number,
  minHf: number,
  leverage: number,
) => Math.max((lt * leverage) / (leverage - 1), minHf)

export type LooperProjectionInput = {
  amount: number
  collateralPriceUsd: number
  debtPriceUsd: number
  leverage: number
  lt: number
  minHf: number
  supplyApy: number
  borrowApy: number
}

export const getNetApy = (
  leverage: number,
  supplyApy: number,
  borrowApy: number,
) => leverage * supplyApy - (leverage - 1) * borrowApy

// Net APY is linear in leverage, so the best value sits at one end of the
// slider. Equal carry picks the lower leverage.
export const getBestNetApy = ({
  minLeverage,
  maxLeverage,
  supplyApy,
  borrowApy,
}: {
  minLeverage: number
  maxLeverage: number
  supplyApy: number
  borrowApy: number
}) => {
  const leverage =
    supplyApy > borrowApy ? maxLeverage : Math.min(minLeverage, maxLeverage)
  return { netApy: getNetApy(leverage, supplyApy, borrowApy), leverage }
}

export const projectLooperPosition = ({
  amount,
  collateralPriceUsd,
  debtPriceUsd,
  leverage,
  lt,
  minHf,
  supplyApy,
  borrowApy,
}: LooperProjectionInput) => {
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

/**
 * In the debt asset: what the build after a deposit borrows, as LooperLogic._rung does.
 * It re-levers the whole position, and stops at the first swap under the minimum.
 */
export const getBuildBorrow = ({
  amount,
  size,
  debt,
  targetLeverage,
  tradeLimit,
  minIntentDebt,
  minIntentAToken,
  collateralPriceInDebt,
}: {
  // collateral
  amount: number
  size: number
  // debt
  debt: number
  targetLeverage: number
  // fraction: 0.05 is 5%
  tradeLimit: number
  // debt
  minIntentDebt: number
  // collateral
  minIntentAToken: number
  collateralPriceInDebt: number
}) => {
  const debtShare = (targetLeverage - 1) / targetLeverage
  const minSwap = Math.max(
    minIntentDebt,
    (minIntentAToken * collateralPriceInDebt) / (1 - tradeLimit),
  )
  const firstSwap = (size + amount) * collateralPriceInDebt * debtShare - debt
  if (firstSwap <= 0 || firstSwap < minSwap) return 0
  // what a swap buys is collateral for the next one, debtShare times its size
  const swaps =
    minSwap > 0
      ? Math.floor(Math.log(minSwap / firstSwap) / Math.log(debtShare)) + 1
      : Infinity
  return (firstSwap * (1 - debtShare ** swaps)) / (1 - debtShare)
}

// In collateral; negative for a gain. One quote covers the whole debt, so it
// overstates the price impact on thin pools a little.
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

// In collateral. A withdraw keeps the leverage, so it repays debt in proportion
// and sells the collateral backing that share; a close sells size − nav.
export const getExitSale = ({
  amount,
  nav,
  leverage,
}: {
  amount: number
  nav: number
  leverage: number
}) => (nav > 0 ? (nav * leverage - nav) * Math.min(1, amount / nav) : 0)

export type ExitQuote = {
  // collateral
  sold: number
  // debt
  out: number
}

/** In collateral; negative when the swap beats the oracle. */
export const getExitCost = ({
  sale,
  quote,
  collateralPriceInDebt,
}: {
  // collateral
  sale: number
  quote: ExitQuote | undefined
  collateralPriceInDebt: number
}) => {
  if (!(sale > 0)) return 0
  if (!quote || !(quote.sold > 0 && collateralPriceInDebt > 0)) return null
  return ((quote.sold - quote.out / collateralPriceInDebt) * sale) / quote.sold
}

/**
 * In collateral. Each step of a partial withdraw sells owed ÷ (1 − trade limit) at the
 * oracle (LooperLogic._grossColl); the surplus repays more debt.
 */
export const getWithdrawSale = ({
  amount,
  nav,
  leverage,
  tradeLimit,
}: {
  amount: number
  nav: number
  leverage: number
  // fraction: 0.05 is 5%
  tradeLimit: number
}) =>
  tradeLimit < 1 ? getExitSale({ amount, nav, leverage }) / (1 - tradeLimit) : 0

/**
 * In collateral: exactly what the debt needs. Each step of a close sells more,
 * but the surplus repays debt and shrinks the next step.
 */
export const getCloseSale = ({
  nav,
  leverage,
}: {
  nav: number
  leverage: number
}) => getExitSale({ amount: nav, nav, leverage })

/**
 * In collateral. The last step's surplus, a few percent of it, arrives in the debt
 * asset.
 */
export const getCloseValue = ({
  nav,
  leverage,
  quote,
  collateralPriceInDebt,
}: {
  nav: number
  leverage: number
  quote: ExitQuote | undefined
  collateralPriceInDebt: number
}) => {
  const exitCost = getExitCost({
    sale: getCloseSale({ nav, leverage }),
    quote,
    collateralPriceInDebt,
  })
  return exitCost === null ? null : nav - exitCost
}

// LooperLogic.CAP_BPS: the share of the free collateral one unwind step may sell.
const UNWIND_CAP = 0.9
const PRICE_MOVE_MARGIN = 1.5

/**
 * Whether a withdraw has to close the position, because a later close of what it
 * leaves would stall: its first step couldn't sell the position's minimum.
 */
export const isClosingWithdraw = ({
  amount,
  nav,
  leverage,
  healthFactor,
  targetLeverage,
  minHf,
  stepHf,
  tradeLimit,
  minIntentAToken,
  minIntentDebt,
  collateralPriceInDebt,
  quote,
}: {
  // collateral
  amount: number
  nav: number
  leverage: number
  healthFactor: number
  targetLeverage: number
  minHf: number
  stepHf: number
  // fraction: 0.05 is 5%
  tradeLimit: number
  // collateral
  minIntentAToken: number
  // debt
  minIntentDebt: number
  collateralPriceInDebt: number
  quote: ExitQuote | undefined
}) => {
  // nav is as last read; once interest accrues, a withdraw of all of it could leave dust
  if (amount >= nav) return true
  if (leverage <= 1) return false

  const sale = getWithdrawSale({ amount, nav, leverage, tradeLimit })
  const worstExitCost = sale * tradeLimit
  const exitCost =
    getExitCost({ sale, quote, collateralPriceInDebt }) ?? worstExitCost
  const left = nav - amount - exitCost

  // Aave's health factor is collateral × LT ÷ debt, with the eMode's LT if one is on
  const lt = (healthFactor * (leverage - 1)) / leverage
  const deployHf = getDeployHealthFactor(lt, minHf, targetLeverage)
  const deployLeverage = deployHf / (deployHf - lt)
  const room =
    UNWIND_CAP * (deployLeverage - (stepHf * (deployLeverage - 1)) / lt)
  const debtFloor =
    collateralPriceInDebt > 0
      ? minIntentDebt / collateralPriceInDebt / (1 - tradeLimit)
      : 0
  const floor = Math.max(minIntentAToken, debtFloor)

  return left * room < PRICE_MOVE_MARGIN * floor
}

/** Aave treats a cap of 0 as uncapped. */
export const getCapRoom = (cap: string, used: string) =>
  Number(cap) > 0 ? Number(cap) - Number(used) : null

/** The ramp supplies `L·E` and borrows `(L−1)·E` worth of debt. */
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
