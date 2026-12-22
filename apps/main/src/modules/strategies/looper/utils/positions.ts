import { sumBy } from "remeda"
import { formatUnits, type Hex } from "viem"

import { type PositionRewardsStatus } from "@/api/rewardsDistributor.utils"
import { type AssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { Ladder } from "@/modules/strategies/looper/config/abi"
import { WAD_DECIMALS } from "@/modules/strategies/looper/config/constants"
import {
  type LooperPair,
  USD_PEGGED,
  YIELD_BEARING,
} from "@/modules/strategies/looper/config/pairs"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { getPositionSupplyApy } from "@/modules/strategies/looper/utils/apy"
import {
  getLoopKind,
  LOOP_KINDS,
  type LoopKind,
} from "@/modules/strategies/looper/utils/loops"
import {
  flattenDustPnl,
  getDirectionalPnl,
  pnlPercent,
} from "@/modules/strategies/looper/utils/pnl"
import {
  type CostStep,
  type CostUnit,
  toCost,
  toRealized,
  toWithdrawn,
} from "@/modules/strategies/looper/utils/pnlHistory"
import { getNetApy } from "@/modules/strategies/looper/utils/projection"
import { getLooperPositionStatus } from "@/modules/strategies/looper/utils/status"
import {
  getShownLeverage,
  getTradeSide,
} from "@/modules/strategies/looper/utils/trade"

type MarketReserve = { priceInUsd: string; eModeCategoryId: number }

export type LooperPairMarket = {
  pair: LooperPair
  data: {
    supplyApy: number | null
    supplyApyWithoutProgram: number | null
    borrowApy: number | null
  } | null
  collateralReserve?: MarketReserve
  debtReserve?: MarketReserve
}

type CostBasis = { data?: CostStep[]; isPending: boolean }

type LooperPositionsInput = {
  positions: LooperPosition[]
  markets: LooperPairMarket[]
  display: (assetId: string) => AssetDisplay
  costBases: ReadonlyMap<Hex, CostBasis>
  // collateral; what closing now would pay, missing while its quote loads or fails
  closeValues: ReadonlyMap<Hex, number>
  rewards: ReadonlyMap<Hex, { prime?: { status?: PositionRewardsStatus } }>
  // ms
  now: number
}

const getMarketKind = ({
  pair,
  collateralReserve,
  debtReserve,
}: LooperPairMarket) =>
  getLoopKind(
    {
      assetId: pair.collateralAssetId,
      eMode: collateralReserve?.eModeCategoryId ?? 0,
    },
    { assetId: pair.debtAssetId, eMode: debtReserve?.eModeCategoryId ?? 0 },
    USD_PEGGED,
  )

/**
 * The contract counts PnL in collateral, which misses a long's price move and a
 * yield-bearing collateral's yield. Null where the contract's PnL holds.
 */
export const getCostUnit = (market: LooperPairMarket): CostUnit | null => {
  const kind = getMarketKind(market)
  if (kind === "directional")
    return getTradeSide(market.pair) === "short" ? null : "usd"
  return YIELD_BEARING.includes(market.pair.collateralAssetId) ? "debt" : null
}

/** Realized PnL counts where PnL does, and in collateral where the contract's PnL holds. */
export const getRealizedUnit = (market: LooperPairMarket): CostUnit =>
  getCostUnit(market) ?? "collateral"

// Aave reports uint256.max when there is no debt
const toHealthFactor = (wad: bigint) =>
  wad >= 2n ** 255n ? Infinity : Number(formatUnits(wad, WAD_DECIMALS))

const toPriceUsd = (reserve: MarketReserve | undefined) =>
  Number(reserve?.priceInUsd ?? 0)

type SizeInput = {
  /** in the collateral */
  nav: number
  /** the contract's loop leverage */
  leverage: number
  collateral: Pick<AssetDisplay, "symbol">
  debt: Pick<AssetDisplay, "symbol">
  collateralPriceUsd: number
  debtPriceUsd: number
}

/** What the position owes, in the debt asset. */
const getDebtAmount = ({
  nav,
  leverage,
  collateralPriceUsd,
  debtPriceUsd,
}: SizeInput) =>
  collateralPriceUsd > 0 && debtPriceUsd > 0
    ? ((nav * leverage - nav) * collateralPriceUsd) / debtPriceUsd
    : null

/**
 * A short is sized perps-style, as the shorted asset it owes (margin × shown
 * leverage); any other loop as the collateral it holds.
 */
export const getShownSize = (pair: LooperPair, input: SizeInput) => {
  const { nav, leverage, collateral, debt, collateralPriceUsd, debtPriceUsd } =
    input
  if (getTradeSide(pair) === "short") {
    const amount = getDebtAmount(input)
    return {
      amount,
      usd: amount === null ? null : amount * debtPriceUsd,
      symbol: debt.symbol,
    }
  }
  const size = nav * leverage
  return {
    amount: size,
    usd: collateralPriceUsd > 0 ? size * collateralPriceUsd : null,
    symbol: collateral.symbol,
  }
}

/** In USD, or in an asset with its USD value next to it. */
export type PnlAmount =
  | { unit: "usd"; usd: number | null }
  | { unit: "asset"; amount: number; symbol: string; usd: number | null }

/** In USD, or in the debt asset for a yield loop on yield-bearing collateral. */
export type LooperPnl = PnlAmount & { percent: number; isApprox: boolean }

const getPositionRow = (
  position: LooperPosition,
  market: LooperPairMarket,
  { display, costBases, closeValues, rewards, now }: LooperPositionsInput,
) => {
  const { pair } = position
  const collateral = display(pair.collateralAssetId)
  const debt = display(pair.debtAssetId)
  const collateralPriceUsd = toPriceUsd(market.collateralReserve)
  const debtPriceUsd = toPriceUsd(market.debtReserve)
  const side = getTradeSide(pair)

  const toCollateral = (value: bigint) =>
    Number(formatUnits(value, collateral.decimals))
  const toUsd = (value: number, priceUsd: number) =>
    priceUsd > 0 ? value * priceUsd : null

  const leverage = Number(formatUnits(position.leverage, WAD_DECIMALS))
  const nav = toCollateral(position.nav)
  const navUsd = toUsd(nav, collateralPriceUsd)
  const size = nav * leverage
  const sizeInput = {
    nav,
    leverage,
    collateral,
    debt,
    collateralPriceUsd,
    debtPriceUsd,
  }

  const costUnit = getCostUnit(market)
  const history = costBases.get(position.address)
  const costBasis = costUnit ? (history ?? { isPending: false }) : null
  // without a quote, PnL stays at the oracle, before the exit cost
  const closeValue = closeValues.get(position.address) ?? null
  const isApprox = closeValue === null
  const getPnl = (): LooperPnl | null => {
    if (!costBasis) {
      const principal = toCollateral(position.principal)
      const pnl =
        closeValue === null
          ? toCollateral(position.pnl)
          : closeValue - principal
      return {
        unit: "usd",
        usd: toUsd(pnl, collateralPriceUsd),
        percent: pnlPercent(pnl, principal),
        isApprox,
      }
    }
    if (!costBasis.data) return null
    const cost = toCost(costBasis.data.at(-1), collateral.decimals)
    if (costUnit === "debt") {
      if (!(collateralPriceUsd > 0 && debtPriceUsd > 0)) return null
      const value = ((closeValue ?? nav) * collateralPriceUsd) / debtPriceUsd
      const { usd: amount, percent } = getDirectionalPnl(value, cost)
      return {
        unit: "asset",
        amount,
        symbol: debt.symbol,
        usd: amount * debtPriceUsd,
        percent,
        isApprox,
      }
    }
    const valueUsd = toUsd(closeValue ?? nav, collateralPriceUsd)
    if (valueUsd === null) return null
    return { unit: "usd", ...getDirectionalPnl(valueUsd, cost), isApprox }
  }

  const pnl = getPnl()

  const costStep = history?.data?.at(-1)
  const toRealizedAmount = (amount: number): PnlAmount => {
    switch (getRealizedUnit(market)) {
      case "usd":
        return { unit: "usd", usd: amount }
      case "debt":
        return {
          unit: "asset",
          amount,
          symbol: debt.symbol,
          usd: toUsd(amount, debtPriceUsd),
        }
      case "collateral":
        return {
          unit: "asset",
          amount,
          symbol: collateral.symbol,
          usd: toUsd(amount, collateralPriceUsd),
        }
    }
  }
  const getRealized = () => {
    if (!history?.data) return null
    const pnl = toRealized(costStep, collateral.decimals)
    const withdrawn = toWithdrawn(costStep, collateral.decimals)
    return {
      pnl: toRealizedAmount(pnl),
      withdrawn: toRealizedAmount(withdrawn),
      cost: toRealizedAmount(withdrawn - pnl),
    }
  }

  const supplyApy = market.data
    ? getPositionSupplyApy(
        market.data,
        rewards.get(position.address)?.prime?.status,
      )
    : null
  const borrowApy = market.data?.borrowApy ?? null

  const status = getLooperPositionStatus(position, now)
  const isSettled = status === "active" || status === "paused"

  return {
    position,
    pair,
    side,
    kind: getMarketKind(market),
    collateral,
    debt,
    collateralPriceUsd,
    debtPriceUsd,
    status,
    leverage,
    shownLeverage: getShownLeverage(pair, leverage),
    nav,
    navUsd,
    size,
    closeValue,
    debtAmount: getDebtAmount(sizeInput),
    shownSize: getShownSize(pair, sizeInput),
    pnl: pnl && flattenDustPnl(pnl),
    isPnlLoading: !!costBasis?.isPending,
    // the unit PnL counts its cost in
    costUnit: getRealizedUnit(market),
    // what partial withdrawals paid, the cost they removed and the difference
    realized: getRealized(),
    isRealizedPnlLoading: !!history?.isPending,
    supplyApy,
    borrowApy,
    netApy:
      supplyApy !== null && borrowApy !== null
        ? getNetApy(leverage, supplyApy, borrowApy)
        : null,
    healthFactor: toHealthFactor(position.healthFactor),
    canDeposit: isSettled && position.ladder === Ladder.None,
    // a paused rung still in flight must be resumed first
    canExit: isSettled && position.pendingKind === 0,
  }
}

export type LooperPositionRow = ReturnType<typeof getPositionRow>

export type LooperPositionSection = {
  kind: LoopKind
  rows: LooperPositionRow[]
  netValueUsd: number
}

export const getLooperPositionSections = (input: LooperPositionsInput) => {
  const rows = input.markets.flatMap((market) =>
    input.positions
      .filter(({ pair }) => pair.slug === market.pair.slug)
      .reverse()
      .map((position) => getPositionRow(position, market, input)),
  )

  const sections = LOOP_KINDS.map((kind): LooperPositionSection => {
    const kindRows = rows.filter((row) => row.kind === kind)
    return {
      kind,
      rows: kindRows,
      netValueUsd: sumBy(kindRows, ({ navUsd }) => navUsd ?? 0),
    }
  }).filter((section) => section.rows.length > 0)

  return {
    sections,
    summary: {
      netValueUsd: sumBy(sections, ({ netValueUsd }) => netValueUsd),
      exposureUsd: sumBy(
        rows,
        ({ navUsd, shownLeverage }) => (navUsd ?? 0) * shownLeverage,
      ),
      lowestHealthFactor: rows.length
        ? Math.min(...rows.map(({ healthFactor }) => healthFactor))
        : null,
    },
  }
}

export type LooperPositionsSummaryFigures = ReturnType<
  typeof getLooperPositionSections
>["summary"]
