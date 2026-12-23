import {
  useQueries,
  useQuery,
  type UseQueryResult,
} from "@tanstack/react-query"
import Big from "big.js"
import { formatUnits, type Hex } from "viem"

import { bestSellQuery } from "@/api/trade"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { WAD_DECIMALS } from "@/modules/strategies/looper/config/constants"
import { type LooperPair } from "@/modules/strategies/looper/config/pairs"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { type LooperPairMarket } from "@/modules/strategies/looper/utils/positions"
import {
  type ExitQuote,
  getCloseSale,
  getCloseValue,
} from "@/modules/strategies/looper/utils/projection"
import { type TProviderContext, useRpcProvider } from "@/providers/rpcProvider"

type Display = ReturnType<typeof useResolveAssetDisplay>

// Interest changes the sale every block; a few digits keep TanStack's query key
// stable between blocks.
const QUOTED_DIGITS = 4
const COMPARED_DIGITS = 8

const exitQuoteQuery = (
  rpc: TProviderContext,
  display: Display,
  pair: LooperPair,
  // collateral
  sale: number,
) => {
  const collateral = display(pair.collateralAssetId)
  const debt = display(pair.debtAssetId)
  return {
    ...bestSellQuery(rpc, {
      assetIn: pair.collateralAssetId,
      assetOut: pair.debtAssetId,
      amountIn:
        sale > 0
          ? Big(sale)
              .prec(QUOTED_DIGITS)
              .round(collateral.decimals, Big.roundDown)
              .toFixed()
          : "",
    }),
    select: ({
      amountIn,
      amountOut,
    }: {
      amountIn: bigint
      amountOut: bigint
    }): ExitQuote => ({
      sold: Number(formatUnits(amountIn, collateral.decimals)),
      out: Number(
        Number(formatUnits(amountOut, debt.decimals)).toPrecision(
          COMPARED_DIGITS,
        ),
      ),
    }),
  }
}

export const useExitQuote = (pair: LooperPair, sale: number) => {
  const rpc = useRpcProvider()
  const display = useResolveAssetDisplay()
  const { data, isLoading, isFetched } = useQuery(
    exitQuoteQuery(rpc, display, pair, sale),
  )
  // TanStack reports isLoading again on every refetch while the query has no data
  return { quote: data, isLoading: isLoading && !isFetched }
}

export const toTradeLimit = (position: LooperPosition) =>
  position.slippageBps / 10_000

const toPriceInDebt = (market: LooperPairMarket | undefined) => {
  const collateralPriceUsd = Number(market?.collateralReserve?.priceInUsd ?? 0)
  const debtPriceUsd = Number(market?.debtReserve?.priceInUsd ?? 0)
  return debtPriceUsd > 0 ? collateralPriceUsd / debtPriceUsd : 0
}

// module-level so useQueries memoizes it; without a combine it also re-renders
// when only a quote's fetch status or timestamp changes
const toQuotes = (results: Pick<UseQueryResult<ExitQuote>, "data">[]) =>
  results.map(({ data }) => data)

/** In the collateral, by position address. */
export const useCloseValues = (
  positions: LooperPosition[],
  markets: LooperPairMarket[],
  enabled: boolean,
): ReadonlyMap<Hex, number> => {
  const rpc = useRpcProvider()
  const display = useResolveAssetDisplay()

  const closes = positions.map((position) => {
    const collateral = display(position.pair.collateralAssetId)
    const nav = Number(formatUnits(position.nav, collateral.decimals))
    const leverage = Number(formatUnits(position.leverage, WAD_DECIMALS))
    return {
      position,
      nav,
      leverage,
      sale: getCloseSale({ nav, leverage }),
      collateralPriceInDebt: toPriceInDebt(
        markets.find(({ pair }) => pair.slug === position.pair.slug),
      ),
    }
  })

  const quotes = useQueries({
    queries: closes.map(({ position, sale }) => {
      const query = exitQuoteQuery(rpc, display, position.pair, sale)
      return { ...query, enabled: enabled && query.enabled }
    }),
    combine: toQuotes,
  })

  return new Map(
    closes.flatMap(({ position, nav, leverage, collateralPriceInDebt }, i) => {
      const closeValue = getCloseValue({
        nav,
        leverage,
        quote: quotes[i],
        collateralPriceInDebt,
      })
      return closeValue === null
        ? []
        : [[position.address, closeValue] as const]
    }),
  )
}
