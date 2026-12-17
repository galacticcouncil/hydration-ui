import { QUERY_KEY_BLOCK_PREFIX } from "@galacticcouncil/utils"
import { useEvmAddress } from "@galacticcouncil/web3-connect"
import { queryOptions, useQuery } from "@tanstack/react-query"
import { erc20Abi, getContract, isAddress, isAddressEqual } from "viem"

import {
  HODLAR,
  HODLAR_ABI,
  HODLAR_IMPLEMENTATION,
  HODLAR_VAULT,
  type HodlarAsset,
  LARK_GENESIS,
  STABLES,
} from "@/modules/strategies/hodlar/config/deployment"
import {
  availableCapacity,
  hodlarPrice,
} from "@/modules/strategies/hodlar/utils/quote"
import { TProviderContext, useRpcProvider } from "@/providers/rpcProvider"

export const HODLAR_KEY = [QUERY_KEY_BLOCK_PREFIX, "hodlar"]
export const isHodlarEnabled = (rpc: Pick<TProviderContext, "genesisHash">) =>
  rpc.genesisHash === LARK_GENESIS

// Lark shares its EVM chain ID with mainnet. Verify the live transport and proxy too.
export const verifyDeployment = async (rpc: TProviderContext) => {
  if (!rpc.isReady || !isHodlarEnabled(rpc))
    throw new Error("HODLAR requires Lark 0")
  const [genesis, seed, implementation] = await Promise.all([
    rpc.papiClient._request<string>("chain_getBlockHash", [0]),
    rpc.papiClient._request<string>("chain_getBlockHash", [28032]),
    rpc.evm.getStorageAt({
      address: HODLAR_VAULT,
      slot: "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc",
    }),
  ])
  if (
    genesis !== LARK_GENESIS ||
    seed !==
      "0xe7eb70458f7e10162198d00c94cbf0da5979ecfc198e32e3ce31c9d6930b3619" ||
    implementation?.slice(-40).toLowerCase() !== HODLAR_IMPLEMENTATION.slice(2)
  )
    throw new Error("HODLAR deployment changed")
}

const vaultQuery = (rpc: TProviderContext) =>
  queryOptions({
    queryKey: [...HODLAR_KEY, "vault", rpc.genesisHash],
    enabled: rpc.isReady && isHodlarEnabled(rpc),
    queryFn: async () => {
      await verifyDeployment(rpc)
      const vault = getContract({
        address: HODLAR_VAULT,
        abi: HODLAR_ABI,
        client: rpc.evm,
      })
      const block = await rpc.evm.getBlock()
      if (Math.abs(Date.now() / 1000 - Number(block.timestamp)) > 120)
        throw new Error("Stale block")
      const at = { blockNumber: block.number }
      const [
        token,
        seeded,
        stables,
        apr,
        cap,
        minimum,
        delay,
        paused,
        active,
        supply,
        queued,
        debt,
        room,
        lastRequest,
        idle,
      ] = await Promise.all([
        vault.read.hodlar(at),
        vault.read.seeded(at),
        vault.read.stables(at),
        vault.read.fixedAPRBps(at),
        vault.read.depositCap(at),
        vault.read.minAmount(at),
        vault.read.withdrawalDelay(at),
        vault.read.paused(at),
        vault.read.activeObligations(at),
        vault.read.activeSupply(at),
        vault.read.queuedObligations(at),
        vault.read.debt(at),
        vault.read.mintRoom(at),
        vault.read.lastRequest(at),
        rpc.evm.readContract({
          ...at,
          address: STABLES[2].address,
          abi: erc20Abi,
          functionName: "balanceOf",
          args: [HODLAR_VAULT],
        }),
      ])
      if (!seeded || !isAddressEqual(token, HODLAR.address))
        throw new Error("Unexpected HODLAR token")
      return {
        apr,
        cap,
        minimum,
        delay,
        paused,
        active,
        supply,
        queued,
        debt,
        room,
        idle,
        lastRequest,
        stables,
        price: hodlarPrice(active, supply),
        available: availableCapacity(cap, active, queued),
        timestamp: block.timestamp,
      }
    },
    retry: 1,
  })

export const useHodlar = () => useQuery(vaultQuery(useRpcProvider()))
export type HodlarState = NonNullable<ReturnType<typeof useHodlar>["data"]>

const walletQuery = (
  rpc: TProviderContext,
  address: string | undefined,
  asset: HodlarAsset,
) =>
  queryOptions({
    queryKey: [...HODLAR_KEY, "wallet", rpc.genesisHash, address, asset.id],
    enabled: rpc.isReady && isHodlarEnabled(rpc) && !!address,
    queryFn: async () => {
      if (!address || !isAddress(address)) throw new Error("Invalid account")
      const token = getContract({
        address: asset.address,
        abi: erc20Abi,
        client: rpc.evm,
      })
      const [balance, allowance, shares] = await Promise.all([
        token.read.balanceOf([address]),
        token.read.allowance([address, HODLAR_VAULT]),
        rpc.evm.readContract({
          address: HODLAR.address,
          abi: erc20Abi,
          functionName: "balanceOf",
          args: [address],
        }),
      ])
      return { balance, allowance, shares }
    },
  })
export const useHodlarWallet = (asset: HodlarAsset) =>
  useQuery(walletQuery(useRpcProvider(), useEvmAddress(), asset))
