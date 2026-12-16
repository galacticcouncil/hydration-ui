import { type Hex, type PublicClient } from "viem"
import { describe, expect, it, vi } from "vitest"

import { HOLLAR_ADDRESS } from "@/modules/strategies/juicer/config/constants"
import type { JuicerVaultConfig } from "@/modules/strategies/juicer/config/vaults"

import { readWeeklyPrimeApr, readYieldPositions } from "./yieldPositions"

vi.mock("@galacticcouncil/utils", () => ({
  getAddressFromAssetId: (id: string) => id,
}))

const vault = (vaultAddress: Hex): JuicerVaultConfig => ({
  vaultAddress,
  assetId: vaultAddress,
  shareAssetId: "1",
  shareName: "Vault",
  shareSymbol: "V",
})
const a = vault("0x01")
const b = vault("0x02")
const usd = 10n ** 8n
const wad = 10n ** 18n

type Read = {
  functionName: string
  address: Hex
  args?: Hex[]
  blockNumber: bigint
}

const setup = (overrides: Record<string, unknown> = {}) => {
  const values: Record<string, unknown> = {
    ADDRESSES_PROVIDER: "0x03",
    getPriceOracle: "0x04",
    getUserAccountData: [400n * usd, 300n * usd],
    totalShares: 4n * wad,
    getReserveData: { currentLiquidityRate: 4n * 10n ** 24n },
    totalAssets: 12_000_000n,
    totalQueuedCollateral: 2_000_000n,
    decimals: 6,
    activePosition: [5n * wad, 0n, 0n],
    ...overrides,
  }
  const readContract = vi.fn(async ({ functionName, address, args }: Read) => {
    if (functionName in values) return values[functionName]
    if (functionName === "sharesOf")
      return args?.[0] === a.vaultAddress ? wad : 3n * wad
    if (functionName === "mainDebt") return address
    if (functionName === "getAssetPrice")
      return args?.[0] === HOLLAR_ADDRESS ? usd : 2n * usd
    throw new Error(functionName)
  })
  const client = {
    readContract,
    getBlockNumber: async () => 400_000n,
    getBlock: async ({ blockNumber = 400_000n } = {}) => ({
      number: blockNumber,
      timestamp: blockNumber * 2n,
    }),
  } as unknown as PublicClient
  return { client, readContract }
}

describe("Juicer yield positions", () => {
  it("allocates supply and debt by loop shares and excludes queued collateral at one block", async () => {
    const { client, readContract } = setup()
    const result = await readYieldPositions(client, [a, b])
    expect(result[a.vaultAddress]).toEqual({
      collateralUsd: 20,
      suppliedUsd: 100,
      loopDebtUsd: 75,
      mainDebtUsd: 5,
    })
    expect(result[b.vaultAddress]).toMatchObject({
      suppliedUsd: 300,
      loopDebtUsd: 225,
    })
    expect(
      readContract.mock.calls.every(([call]) => call.blockNumber === 400_000n),
    ).toBe(true)
  })

  it("isolates a failed ledger read from the other vault", async () => {
    const { client, readContract } = setup()
    const read = readContract.getMockImplementation()!
    readContract.mockImplementation(async (call) => {
      if (
        call.functionName === "activePosition" &&
        call.address === b.vaultAddress
      )
        throw new Error("unavailable")
      return read(call)
    })
    const positions = await readYieldPositions(client, [a, b])
    expect(positions[a.vaultAddress]?.mainDebtUsd).toBe(5)
    expect(positions[b.vaultAddress]).toBeNull()
  })

  it("distinguishes no deployed shares from no active collateral", async () => {
    const idle = setup({ totalShares: 0n, sharesOf: 0n })
    expect(
      (await readYieldPositions(idle.client, [a]))[a.vaultAddress],
    ).toMatchObject({
      suppliedUsd: 0,
      loopDebtUsd: 0,
      mainDebtUsd: 5,
    })
    const empty = setup({ totalQueuedCollateral: 12_000_000n })
    expect(
      (await readYieldPositions(empty.client, [a]))[a.vaultAddress],
    ).toBeNull()
  })
})

describe("PRIME week", () => {
  it("annualises oracle growth over elapsed time and adds current lending interest", async () => {
    const { client, readContract } = setup()
    const read = readContract.getMockImplementation()!
    readContract.mockImplementation(async (call) =>
      call.functionName === "getAssetPrice" && call.blockNumber === 97_600n
        ? 199_800_000n
        : read(call),
    )
    expect(await readWeeklyPrimeApr(client)).toBeCloseTo(
      (Math.log(2000 / 1998) * 365) / 7 + 0.004,
      10,
    )
  })

  it("omits a comparison when the oracle returns a zero price", async () => {
    expect(
      await readWeeklyPrimeApr(setup({ getAssetPrice: 0n }).client),
    ).toBeNull()
  })
})
