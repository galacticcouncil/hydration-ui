import { sumBy } from "remeda"
import { formatUnits, type Hex } from "viem"

import { type PositionRewardsStatus } from "@/api/rewardsDistributor.utils"
import { type AssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { Ladder } from "@/modules/strategies/looper/config/abi"
import { WAD_DECIMALS } from "@/modules/strategies/looper/config/constants"
import {
  type LooperPair,
  USD_PEGGED,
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
  toCostUsd,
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

/** The contract counts PnL in collateral, which misses a long's price move. */
export const needsCostBasis = (market: LooperPairMarket) =>
  getMarketKind(market) === "directional" &&
  getTradeSide(market.pair) !== "short"

// Aave reports uint256.max when there is no debt
const toHealthFactor = (wad: bigint) =>
  wad >= 2n ** 255n ? Infinity : Number(formatUnits(wad, WAD_DECIMALS))

const toPriceUsd = (reserve: MarketReserve | undefined) =>
  Number(reserve?.priceInUsd ?? 0)

const getPositionRow = (
  position: LooperPosition,
  market: LooperPairMarket,
  { display, costBases, rewards, now }: LooperPositionsInput,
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
  const debtAmount =
    collateralPriceUsd > 0 && debtPriceUsd > 0
      ? ((size - nav) * collateralPriceUsd) / debtPriceUsd
      : null

  const costBasis = needsCostBasis(market)
    ? (costBases.get(position.address) ?? { isPending: false })
    : null
  const getPnl = () => {
    if (!costBasis) {
      const pnl = toCollateral(position.pnl)
      return {
        usd: toUsd(pnl, collateralPriceUsd),
        percent: pnlPercent(pnl, toCollateral(position.principal)),
      }
    }
    if (!costBasis.data || navUsd === null) return null
    return getDirectionalPnl(
      navUsd,
      toCostUsd(costBasis.data.at(-1), collateral.decimals),
    )
  }

  const pnl = getPnl()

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
    debtAmount,
    shownSize:
      side === "short"
        ? {
            amount: debtAmount,
            usd: debtAmount === null ? null : debtAmount * debtPriceUsd,
            symbol: debt.symbol,
          }
        : {
            amount: size,
            usd: toUsd(size, collateralPriceUsd),
            symbol: collateral.symbol,
          },
    pnl: pnl && flattenDustPnl(pnl),
    isPnlLoading: !!costBasis?.isPending,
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
