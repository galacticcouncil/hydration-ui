import { describe, expect, it, vi } from "vitest"

import { getXcIntentsSwapParams } from "@/modules/trade/swap/sections/XcSwap/lib/xcIntentsSwapParams"
import { XcChain } from "@/modules/trade/swap/sections/XcSwap/types"

// meta.ts pulls in wallet and asset-metadata modules; only the placeholders are needed
vi.mock("@/modules/trade/swap/sections/XcSwap/config/meta", () => ({
  XC_SWAP_RECIPIENT_PLACEHOLDERS: { near: "alice.near" },
}))

const nearChain: XcChain = {
  key: "near",
  name: "NEAR",
  platform: "near",
  logo: "",
  addressValidator: (address) => address.endsWith(".near"),
}

const args = {
  account: {
    address: "7KATdGakyhfBGnAt3XVgXTL7cYjzRXeSZHezKNtENcbwWibb",
    rawAddress: "0x5aaeb6053f3e94c9b9a09f33669435e7ef1beaed",
  },
  assetIn: 5,
  amountIn: 1_000_000_000_000n,
  destination: "nep141:wrap.near",
  destChain: nearChain,
  destAddress: "bob.near",
  slippage: 0.5,
}

describe("getXcIntentsSwapParams", () => {
  it("builds the swap params with a checksummed refund address", () => {
    expect(getXcIntentsSwapParams(args)).toEqual({
      account: "7KATdGakyhfBGnAt3XVgXTL7cYjzRXeSZHezKNtENcbwWibb",
      assetIn: 5,
      amountIn: 1_000_000_000_000n,
      destination: "nep141:wrap.near",
      recipient: "bob.near",
      refundTo: "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed",
      slippage: 0.5,
    })
  })

  it("quotes to the chain's placeholder until a valid recipient is entered", () => {
    expect(
      getXcIntentsSwapParams({ ...args, destAddress: "bob" })?.recipient,
    ).toBe("alice.near")
    expect(
      getXcIntentsSwapParams({ ...args, destAddress: "" })?.recipient,
    ).toBe("alice.near")
  })

  it("has no params without a connected account", () => {
    expect(getXcIntentsSwapParams({ ...args, account: null })).toBeNull()
  })

  it("has no params when the account has no Ethereum refund address", () => {
    expect(
      getXcIntentsSwapParams({
        ...args,
        account: {
          address: "7KATdGakyhfBGnAt3XVgXTL7cYjzRXeSZHezKNtENcbwWibb",
          rawAddress:
            "0xd43593c715fdd31c61141abd04a99fd6822c8558854ccde39a5684e7a56da27d",
        },
      }),
    ).toBeNull()
  })

  it("has no params until an amount is entered", () => {
    expect(getXcIntentsSwapParams({ ...args, amountIn: 0n })).toBeNull()
  })
})
