import { useQueries, useQuery } from "@tanstack/react-query"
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

// Interest moves the sale every block; quoting it to a few digits keeps the
// query, and the value shown, until the next block refreshes it. The exit cost
// scales the quote back to the exact sale.
const QUOTED_DIGITS = 4

/** Sells collateral for debt, as the unwind does; refreshed every block. */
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
      out: Number(formatUnits(amountOut, debt.decimals)),
    }),
  }
}

export const useExitQuote = (pair: LooperPair, sale: number) => {
  const rpc = useRpcProvider()
  const display = useResolveAssetDisplay()
  return useQuery(exitQuoteQuery(rpc, display, pair, sale))
}

/** The position's trade limit as a fraction; the contract keeps basis points. */
export const toTradeLimit = (position: LooperPosition) =>
  position.slippageBps / 10_000

const toPriceInDebt = (market: LooperPairMarket | undefined) => {
  const collateralPriceUsd = Number(market?.collateralReserve?.priceInUsd ?? 0)
  const debtPriceUsd = Number(market?.debtReserve?.priceInUsd ?? 0)
  return debtPriceUsd > 0 ? collateralPriceUsd / debtPriceUsd : 0
}

/**
 * What closing each position now would pay, in collateral, from one quote per
 * position. A position left out has no quote yet, or its quote failed.
 */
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
    const tradeLimit = toTradeLimit(position)
    return {
      position,
      nav,
      leverage,
      tradeLimit,
      sale: getCloseSale({ nav, leverage, tradeLimit }),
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
  })

  return new Map(
    closes.flatMap(
      (
        { position, nav, leverage, tradeLimit, sale, collateralPriceInDebt },
        i,
      ) => {
        // nothing to repay, nothing to sell
        if (!(sale > 0)) return [[position.address, nav] as const]
        const quote = quotes[i]?.data
        if (!quote || !(collateralPriceInDebt > 0)) return []
        return [
          [
            position.address,
            getCloseValue({
              nav,
              leverage,
              tradeLimit,
              quote,
              collateralPriceInDebt,
            }),
          ] as const,
        ]
      },
    ),
  )
}
