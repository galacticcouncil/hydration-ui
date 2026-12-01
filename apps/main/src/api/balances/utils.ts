import { useAccount } from "@galacticcouncil/web3-connect"
import { AssetAmount } from "@galacticcouncil/xc-core"
import { queryOptions, useQuery } from "@tanstack/react-query"
import Big from "big.js"
import { millisecondsInMinute } from "date-fns/constants"
import { Binary } from "polkadot-api"
import { isNonNullish } from "remeda"
import { firstValueFrom } from "rxjs"

import { TAssetData } from "@/api/assets"
import {
  mergeBalances,
  watchFilteredAccountBalances,
} from "@/api/balances/account.utils"
import { splitReserves } from "@/api/balances/reserves.utils"
import {
  AccountBalanceFilter,
  Balance,
  BalanceData,
  EMPTY_BALANCES,
  TokenLockType,
  TokenReserveType,
} from "@/api/balances/types"
import { Papi } from "@/api/rpcClient"
import { ENV } from "@/config/env"
import { TProviderContext, useRpcProvider } from "@/providers/rpcProvider"
import { NATIVE_ASSET_ID } from "@/utils/consts"

const isKnownTokenLockType = (type: string): type is TokenLockType => {
  return Object.values(TokenLockType).includes(type as TokenLockType)
}

export const nativeTokenLocksQuery = (
  { papi, isReady }: TProviderContext,
  address: string,
) => {
  return queryOptions({
    queryKey: ["balances", "native-lock", address],
    queryFn: async () => {
      const locks = await papi.query.Balances.Locks.getValue(address, {
        at: "best",
      })

      return locks
        .map(({ id, amount }) => {
          const type = Binary.toText(Binary.fromHex(id))

          if (!isKnownTokenLockType(type)) {
            return null
          }

          return {
            type,
            amount,
          }
        })
        .filter((lock) => lock !== null)
    },
    enabled: isReady && !!address,
  })
}

export const useNativeTokenLocks = () => {
  const { account } = useAccount()

  return useQuery({
    ...nativeTokenLocksQuery(useRpcProvider(), account?.address ?? ""),
    select: (locks) => new Map(locks.map((l) => [l.type, l.amount])),
  })
}

export const tokenReservesQuery = (
  { papi, papiClient, isReady }: TProviderContext,
  address: string,
  tokenId: string,
) => {
  return queryOptions({
    queryKey: ["reserves", address, tokenId],
    queryFn: async () => {
      // Reserves and intents change together, so both are read at one block
      const [bestBlock] = await papiClient.getBestBlocks()
      const at = bestBlock?.hash ?? "best"

      const rawReserves =
        tokenId === NATIVE_ASSET_ID
          ? await papi.query.Balances.Reserves.getValue(address, { at })
          : await papi.query.Tokens.Reserves.getValue(
              address,
              Number(tokenId),
              { at },
            )

      const reserves = rawReserves.map(({ id, amount }) => ({
        type: Binary.toText(Binary.fromHex(id)),
        amount,
      }))

      if (!reserves.some(({ type }) => type === TokenReserveType.Intent)) {
        return splitReserves(reserves, [], tokenId)
      }

      const entries = await papi.query.Intent.AccountIntents.getEntries(
        address,
        { at },
      )
      const intents = await papi.query.Intent.Intents.getValues(
        entries.map(({ keyArgs: [, id] }) => [id] as const),
        { at },
      )

      return splitReserves(
        reserves,
        intents.filter(isNonNullish).map(({ data }) => data),
        tokenId,
      )
    },
    enabled: isReady && !!address,
  })
}

export const useAccountTokenReserves = (tokenId: string) => {
  const { account } = useAccount()

  return useQuery(
    tokenReservesQuery(useRpcProvider(), account?.address ?? "", tokenId),
  )
}

export const parseNativeBalanceData = (
  { data }: Awaited<ReturnType<Papi["query"]["System"]["Account"]["getValue"]>>,
  assetId: string,
  address: string,
) => {
  const freeBalance = new Big(data.free.toString())
  const frozenBalance = new Big(data.frozen.toString())
  const reservedBalance = new Big(data.reserved.toString())
  const balance = freeBalance.minus(frozenBalance)
  const total = freeBalance.plus(reservedBalance)

  return {
    accountId: address,
    assetId,
    balance: balance.toString(),
    total: total.toString(),
    freeBalance: freeBalance.toString(),
    reservedBalance: reservedBalance.toString(),
  }
}

export const parseTokenBalanceData = (
  data: Awaited<ReturnType<Papi["query"]["Tokens"]["Accounts"]["getValue"]>>,
  assetId: string,
  address: string,
) => {
  const freeBalance = new Big(data.free.toString())
  const frozenBalance = new Big(data.frozen.toString())
  const reservedBalance = new Big(data.reserved.toString())
  const balance = freeBalance.minus(frozenBalance)
  const total = freeBalance.plus(reservedBalance)

  return {
    accountId: address,
    assetId,
    balance: balance.toString(),
    total: total.toString(),
    freeBalance: freeBalance.toString(),
    reservedBalance: reservedBalance.toString(),
  }
}

export const tokenBalanceQuery = (
  { papi, isReady }: TProviderContext,
  tokenId: string,
  address: string | undefined | null,
) => {
  return queryOptions({
    queryKey: ["tokenBalance", tokenId, address],
    queryFn: async (): Promise<BalanceData> => {
      if (tokenId === NATIVE_ASSET_ID) {
        const res = await papi.query.System.Account.getValue(address ?? "", {
          at: "best",
        })

        return parseNativeBalanceData(res, tokenId, address ?? "")
      }

      const res = await papi.query.Tokens.Accounts.getValue(
        address ?? "",
        Number(tokenId),
        {
          at: "best",
        },
      )

      return parseTokenBalanceData(res, tokenId, address ?? "")
    },
    enabled: isReady && !!address && !!tokenId,
  })
}

export const HDXStakingBalanceQuery = (
  rpc: TProviderContext,
): ReturnType<typeof tokenBalanceQuery> => ({
  ...tokenBalanceQuery(rpc, NATIVE_ASSET_ID, ENV.VITE_TRSRY_ADDR),
  staleTime: Infinity,
})

export const HDXIssuanceQuery = ({ papi, isReady }: TProviderContext) => {
  return queryOptions({
    queryKey: ["hdxIssuance"],
    queryFn: async () => {
      const [totalissuance, inactiveIssuance] = await Promise.all([
        papi.query.Balances.TotalIssuance.getValue({ at: "best" }),
        papi.query.Balances.InactiveIssuance.getValue({ at: "best" }),
      ])

      return totalissuance - inactiveIssuance
    },
    enabled: isReady,
    staleTime: millisecondsInMinute,
  })
}

export const mapHydrationBalancesToAssetAmounts = (
  balances: Balance[],
  getAsset: (id: string) => TAssetData | undefined,
  includeAsset: (meta: TAssetData) => boolean,
): AssetAmount[] =>
  balances.flatMap((entry) => {
    const meta = getAsset(entry.assetId)
    if (!meta || !includeAsset(meta)) return []

    return [
      new AssetAmount({
        key: meta.id,
        originSymbol: meta.symbol,
        amount: entry.total,
        decimals: meta.decimals,
        symbol: meta.symbol,
      }),
    ]
  })

export const fetchHydrationRegistryAssetAmounts = async ({
  address,
  sdk,
  papi,
  filter,
  getAsset,
  isToken,
  isErc20,
}: {
  address: string
  sdk: TProviderContext["sdk"]
  papi: TProviderContext["papi"]
  filter: AccountBalanceFilter
  getAsset: (id: string) => TAssetData | undefined
  isToken: (asset: TAssetData) => boolean
  isErc20: (asset: TAssetData) => boolean
}): Promise<AssetAmount[]> => {
  const chunk = await firstValueFrom(
    watchFilteredAccountBalances({ sdk, papi }, address, filter),
  )

  return mapHydrationBalancesToAssetAmounts(
    Object.values(mergeBalances(EMPTY_BALANCES, chunk)),
    getAsset,
    (meta) => isToken(meta) || isErc20(meta),
  )
}
