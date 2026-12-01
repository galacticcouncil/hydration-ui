import { WalletProviderType } from "@/config/providers"
import { NotInstalledError } from "@/utils/errors"
import { BaseBitcoinWallet } from "@/wallets/BaseBitcoinWallet"
import { BaseSubstrateWallet } from "@/wallets/BaseSubstrateWallet"

import logo from "./logo.svg"

export class Enkrypt extends BaseSubstrateWallet {
  provider = WalletProviderType.Enkrypt
  accessor = "enkrypt"
  title = "Enkrypt"
  installUrl = "https://www.enkrypt.com/#overview"
  logo = logo
}

export class EnkryptBtc extends BaseBitcoinWallet {
  provider = WalletProviderType.EnkryptBtc
  title = "Enkrypt"
  installUrl = "https://www.enkrypt.com/#overview"
  logo = logo

  get installed() {
    return !!window.enkrypt?.providers?.bitcoin
  }

  protected async readAddresses(approve: boolean) {
    const bitcoin = window.enkrypt?.providers?.bitcoin
    if (!bitcoin) throw new NotInstalledError(this)
    return approve ? bitcoin.requestAccounts() : bitcoin.getAccounts()
  }
}
