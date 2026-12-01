import { describe, expect, it } from "vitest"

import { WalletProviderType } from "@/config/providers"
import { BaseBitcoinWallet } from "@/wallets/BaseBitcoinWallet"

const SEGWIT = "bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq"
const TESTNET = "tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx"
const LITECOIN = "ltc1qg82tvq4p0yr3f5c8x4d3vyc0hj4a5dpzrv9xpn"

class StubWallet extends BaseBitcoinWallet {
  provider = WalletProviderType.EnkryptBtc
  title = "Stub"
  constructor(private addresses: string[]) {
    super()
  }
  get installed() {
    return true
  }
  protected async readAddresses() {
    return this.addresses
  }
}

describe("BaseBitcoinWallet", () => {
  it("keeps only mainnet addresses", async () => {
    const wallet = new StubWallet([TESTNET, SEGWIT, LITECOIN, SEGWIT])
    await wallet.enable()

    expect((await wallet.getAccounts()).map((a) => a.address)).toEqual([SEGWIT])
  })

  it("fails without a mainnet address", async () => {
    await expect(new StubWallet([TESTNET]).enable()).rejects.toThrow(
      "Stub has no Bitcoin mainnet address.",
    )
  })
})
