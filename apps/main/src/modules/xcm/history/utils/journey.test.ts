import { chainsMap } from "@galacticcouncil/xc-cfg"
import { ChainEcosystem } from "@galacticcouncil/xc-core"
import { XcJourney } from "@galacticcouncil/xc-scan"
import { describe, expect, it, vi } from "vitest"

import {
  fromXcScanChainId,
  getChainXcScanUrn,
  isXcSwapLegJourney,
} from "@/modules/xcm/history/utils/journey"

// The urn helpers are pure; stub the ui modules so the icon graph isn't loaded.
vi.mock("@galacticcouncil/ui/assets/icons", () => ({}))
vi.mock("@galacticcouncil/ui/components", () => ({}))

const getChain = (key: string) => {
  const chain = chainsMap.get(key)
  if (!chain) throw new Error(`Unknown chain: ${key}`)
  return chain
}

describe("getChainXcScanUrn", () => {
  it("files NEAR mainnet under the indexer's id", () => {
    expect(getChainXcScanUrn(getChain("near"))).toBe("urn:ocn:near:397")
  })

  it("keeps near_testnet off the mainnet urn", () => {
    expect(getChainXcScanUrn(getChain("near_testnet"))).toBe(
      "urn:ocn:near:near_testnet",
    )
  })

  it.each([
    ["hydration", "urn:ocn:polkadot:2034"],
    ["assethub_kusama", "urn:ocn:kusama:1000"],
    ["ethereum", "urn:ocn:ethereum:1"],
    ["base", "urn:ocn:ethereum:8453"],
    ["solana", "urn:ocn:solana:101"],
    ["sui", "urn:ocn:sui:0x35834a8a"],
  ])("builds the %s urn from its chain id", (key, urn) => {
    expect(getChainXcScanUrn(getChain(key))).toBe(urn)
  })
})

describe("fromXcScanChainId", () => {
  it("maps the NEAR indexer id back to the chain key", () => {
    const network = { ecosystem: ChainEcosystem.Near, chainId: "397" }

    expect(fromXcScanChainId(network)).toBe("near")
  })

  it.each([
    [ChainEcosystem.Ethereum, "397"],
    [ChainEcosystem.Polkadot, "2034"],
  ])("passes the %s id %s through", (ecosystem, chainId) => {
    expect(fromXcScanChainId({ ecosystem, chainId })).toBe(chainId)
  })
})

describe("isXcSwapLegJourney", () => {
  const journeyTo = (to: string) => ({ to }) as XcJourney

  it("hides a leg to the intents v2 Ethereum receiver", () => {
    expect(
      isXcSwapLegJourney(
        journeyTo("0x31AB66509a8a0b5a0fdf33ff4a4297481863035c"),
      ),
    ).toBe(true)
  })

  it("hides a leg to the old xc-swap receiver", () => {
    expect(
      isXcSwapLegJourney(
        journeyTo("0x2173f6ece25768e7efc5199f70f8783d88ba63c8"),
      ),
    ).toBe(true)
  })

  it("keeps a transfer to the user", () => {
    expect(
      isXcSwapLegJourney(
        journeyTo("0x553f022201fa7c88e6cc10d1c688b157d6fa7775"),
      ),
    ).toBe(false)
  })
})
