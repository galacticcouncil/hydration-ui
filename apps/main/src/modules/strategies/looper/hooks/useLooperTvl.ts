import {
  useMoneyMarket,
  useReserveSummaries,
} from "@galacticcouncil/money-market/react"
import { useQuery } from "@tanstack/react-query"
import { range } from "remeda"
import { formatUnits } from "viem"

import { reserveAssetId } from "@/modules/money-market/reserves/reserves"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import {
  LOOPER_FACTORY_ABI,
  LOOPER_POSITION_ABI,
} from "@/modules/strategies/looper/config/abi"
import { LOOPER_QUERY_KEY_PREFIX } from "@/modules/strategies/looper/config/constants"
import { LOOPER_FACTORY } from "@/modules/strategies/looper/config/pairs"
import { useRpcProvider } from "@/providers/rpcProvider"

/** Net value in USD of every position, including loops no longer offered. */
export const useLooperTvl = () => {
  const { evm, isReady } = useRpcProvider()
  const { market } = useMoneyMarket()
  const display = useResolveAssetDisplay()
  const reserves = useReserveSummaries()

  // reads every position ever opened, an indexer would replace the
  // scan. Closed positions stay in: their nav is 0.
  const positions = useQuery({
    queryKey: [LOOPER_QUERY_KEY_PREFIX, "tvl", LOOPER_FACTORY],
    enabled: isReady,
    queryFn: async () => {
      const factory = {
        address: LOOPER_FACTORY,
        abi: LOOPER_FACTORY_ABI,
      } as const
      const nextId = await evm.readContract({
        ...factory,
        functionName: "nextId",
      })
      const addresses = await Promise.all(
        range(1, Number(nextId)).map((id) =>
          evm.readContract({
            ...factory,
            functionName: "predict",
            args: [BigInt(id)],
          }),
        ),
      )
      return Promise.all(
        addresses.map(async (address) => {
          const position = { address, abi: LOOPER_POSITION_ABI } as const
          const [params, nav] = await Promise.all([
            evm.readContract({ ...position, functionName: "params" }),
            evm.readContract({ ...position, functionName: "nav" }),
          ])
          return { collateral: params.collateral, nav }
        }),
      )
    },
  })

  const prices = new Map(
    reserves.data?.map((r) => [
      r.underlyingAsset.toLowerCase(),
      Number(r.priceInUsd),
    ]),
  )

  const tvl =
    positions.data && reserves.data
      ? positions.data.reduce((sum, { collateral, nav }) => {
          const { decimals } = display(reserveAssetId(collateral, market))
          const price = prices.get(collateral.toLowerCase()) ?? 0
          return sum + Number(formatUnits(nav, decimals)) * price
        }, 0)
      : null

  return {
    tvl,
    isLoading: tvl === null && !positions.isError && !reserves.isError,
  }
}
