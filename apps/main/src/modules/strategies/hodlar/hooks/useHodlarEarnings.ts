import { useEvmAddress } from "@galacticcouncil/web3-connect"
import { queryOptions, useQuery } from "@tanstack/react-query"
import {
  type Address,
  erc20Abi,
  getAbiItem,
  isAddress,
  isAddressEqual,
  zeroAddress,
} from "viem"

import {
  HODLAR,
  HODLAR_ABI,
  HODLAR_DEPLOYMENT_BLOCK,
  HODLAR_EVENTS,
  HODLAR_VAULT,
} from "@/modules/strategies/hodlar/config/deployment"
import {
  type HodlarState,
  isHodlarEnabled,
} from "@/modules/strategies/hodlar/hooks/useHodlar"
import {
  earnedSinceWithdrawal,
  type HodlarFlow,
} from "@/modules/strategies/hodlar/utils/earnings"
import { valueOf } from "@/modules/strategies/hodlar/utils/quote"
import { type TProviderContext, useRpcProvider } from "@/providers/rpcProvider"

const TRANSFER = getAbiItem({ abi: erc20Abi, name: "Transfer" })
const external = (account: Address) =>
  !isAddressEqual(account, zeroAddress) &&
  !isAddressEqual(account, HODLAR_VAULT)

const flowsQuery = (
  rpc: TProviderContext,
  owner: string | undefined,
  shares: bigint | undefined,
) =>
  queryOptions({
    queryKey: ["hodlar", "flows", rpc.genesisHash, owner, shares?.toString()],
    enabled: rpc.isReady && isHodlarEnabled(rpc) && !!owner && !!shares,
    queryFn: async () => {
      if (!owner || !isAddress(owner)) throw new Error("Invalid account")
      const toBlock = await rpc.evm.getBlockNumber()
      const vault = {
        address: HODLAR_VAULT,
        fromBlock: HODLAR_DEPLOYMENT_BLOCK,
        toBlock,
        strict: true,
      } as const
      const token = { ...vault, address: HODLAR.address }
      const [balance, deposits, mints, requests, incoming, outgoing] =
        await Promise.all([
          rpc.evm.readContract({
            address: HODLAR.address,
            abi: erc20Abi,
            functionName: "balanceOf",
            args: [owner],
            blockNumber: toBlock,
          }),
          rpc.evm.getLogs({
            ...vault,
            event: HODLAR_EVENTS.deposited,
            args: { user: owner },
          }),
          rpc.evm.getLogs({
            ...vault,
            event: HODLAR_EVENTS.minted,
            args: { to: owner },
          }),
          rpc.evm.getLogs({
            ...vault,
            event: HODLAR_EVENTS.requested,
            args: { owner },
          }),
          rpc.evm.getLogs({ ...token, event: TRANSFER, args: { to: owner } }),
          rpc.evm.getLogs({ ...token, event: TRANSFER, args: { from: owner } }),
        ])
      const transfers = await Promise.all(
        [
          ...incoming
            .filter((log) => external(log.args.from))
            .map((log) => ({ log, sign: 1n })),
          ...outgoing
            .filter((log) => external(log.args.to))
            .map((log) => ({ log, sign: -1n })),
        ].map(async ({ log, sign }): Promise<HodlarFlow> => {
          const at = {
            address: HODLAR_VAULT,
            abi: HODLAR_ABI,
            blockNumber: log.blockNumber,
          } as const
          const [active, supply] = await Promise.all([
            rpc.evm.readContract({ ...at, functionName: "activeObligations" }),
            rpc.evm.readContract({ ...at, functionName: "activeSupply" }),
          ])
          return {
            block: log.blockNumber,
            index: log.logIndex,
            shares: sign * log.args.value,
            value: sign * valueOf(log.args.value, active, supply),
          }
        }),
      )
      const flows: HodlarFlow[] = [
        ...[...deposits, ...mints].map((log) => ({
          block: log.blockNumber,
          index: log.logIndex,
          shares: log.args.hodlar,
          value: log.args.value,
        })),
        ...requests.map((log) => ({
          block: log.blockNumber,
          index: log.logIndex,
          shares: log.args.hodlar,
          value: log.args.owed,
          request: true,
        })),
        ...transfers,
      ]
      return { flows, shares: balance }
    },
  })

export const useHodlarEarnings = (
  vault: HodlarState,
  shares: bigint | undefined,
) => {
  const { data } = useQuery(
    flowsQuery(useRpcProvider(), useEvmAddress(), shares),
  )
  if (!data || !data.shares) return null
  return earnedSinceWithdrawal(
    data.flows,
    data.shares,
    vault.active,
    vault.supply,
  )
}
