import { getAddressFromAssetId } from "@galacticcouncil/utils"
import { formatUnits, getContract, type Hex, type PublicClient } from "viem"

import {
  MAIN_DEBT_ABI,
  POOL_ABI,
  PRICE_ORACLE_ABI,
  SUBLOOP_ABI,
  VAULT_ABI,
} from "@/modules/strategies/juicer/config/abi"
import {
  HOLLAR_ADDRESS,
  POOL_ADDRESS,
  PRIME_ADDRESS,
  SUBLOOP_ADDRESS,
} from "@/modules/strategies/juicer/config/constants"
import type { JuicerVaultConfig } from "@/modules/strategies/juicer/config/vaults"

import type { VaultPosition } from "./accounting"

const readOracle = async (client: PublicClient, blockNumber: bigint) => {
  const at = { blockNumber }
  const contract = (address: Hex) =>
    getContract({ address, abi: PRICE_ORACLE_ABI, client })
  const provider = await contract(POOL_ADDRESS).read.ADDRESSES_PROVIDER(at)
  const oracle = await contract(provider).read.getPriceOracle(at)
  return contract(oracle)
}

const usd = (amount: bigint) => Number(formatUnits(amount, 8))

export const readYieldPositions = async (
  client: PublicClient,
  vaults: JuicerVaultConfig[],
) => {
  const blockNumber = await client.getBlockNumber()
  const at = { blockNumber }
  const pool = getContract({ address: POOL_ADDRESS, abi: POOL_ABI, client })
  const loop = getContract({
    address: SUBLOOP_ADDRESS,
    abi: SUBLOOP_ABI,
    client,
  })
  const [oracle, totalShares, [supplied, borrowed]] = await Promise.all([
    readOracle(client, blockNumber),
    loop.read.totalShares(at),
    pool.read.getUserAccountData([SUBLOOP_ADDRESS], at),
  ])
  const hollar = oracle.read.getAssetPrice([HOLLAR_ADDRESS], at)

  const readVault = async ({
    vaultAddress,
    assetId,
  }: JuicerVaultConfig): Promise<VaultPosition | null> => {
    const vault = getContract({ address: vaultAddress, abi: VAULT_ABI, client })
    const [assets, queued, decimals, shares, ledger, price, hollarPrice] =
      await Promise.all([
        vault.read.totalAssets(at),
        vault.read.totalQueuedCollateral(at),
        vault.read.decimals(at),
        loop.read.sharesOf([vaultAddress], at),
        vault.read.mainDebt(at),
        oracle.read.getAssetPrice([getAddressFromAssetId(assetId) as Hex], at),
        hollar,
      ])
    if (
      assets <= queued ||
      shares > totalShares ||
      price === 0n ||
      hollarPrice === 0n
    )
      return null
    const [debt] = await client.readContract({
      address: ledger,
      abi: MAIN_DEBT_ABI,
      functionName: "activePosition",
      blockNumber,
    })

    // exits already unwinding have their own debt. idle HOLLAR earns no PRIME yield.
    const shareOf = (amount: bigint) =>
      totalShares === 0n ? 0 : usd((amount * shares) / totalShares)
    return {
      collateralUsd:
        Number(formatUnits(assets - queued, decimals)) * usd(price),
      suppliedUsd: shareOf(supplied),
      loopDebtUsd: shareOf(borrowed),
      mainDebtUsd: Number(formatUnits(debt, 18)) * usd(hollarPrice),
    }
  }

  return Object.fromEntries(
    await Promise.all(
      vaults.map(
        async (vault) =>
          [
            vault.vaultAddress,
            await readVault(vault).catch(() => null),
          ] as const,
      ),
    ),
  )
}

const DAY = 86_400

// estimate the lookback in blocks, then annualise over the observed timestamps
export const readWeeklyPrimeApr = async (client: PublicClient) => {
  const { number, timestamp } = await client.getBlock()
  const probe = 20_000n
  if (number <= probe) return null
  const near = await client.getBlock({ blockNumber: number - probe })
  const elapsed = timestamp - near.timestamp
  if (elapsed <= 0n) return null
  const past = number - (probe * BigInt(7 * DAY)) / elapsed
  if (past <= 0n) return null
  const [oracle, then, reserve] = await Promise.all([
    readOracle(client, number),
    client.getBlock({ blockNumber: past }),
    client.readContract({
      address: POOL_ADDRESS,
      abi: POOL_ABI,
      functionName: "getReserveData",
      args: [PRIME_ADDRESS],
      blockNumber: number,
    }),
  ])
  const seconds = Number(timestamp - then.timestamp)
  if (seconds < 6 * DAY || seconds > 8 * DAY) return null
  const [now, before] = await Promise.all([
    oracle.read.getAssetPrice([PRIME_ADDRESS], { blockNumber: number }),
    oracle.read.getAssetPrice([PRIME_ADDRESS], { blockNumber: past }),
  ])
  if (!now || !before) return null
  const growth =
    Math.log(Number(now) / Number(before)) * ((365 * DAY) / seconds)
  return growth + Number(reserve.currentLiquidityRate) / 1e27
}
