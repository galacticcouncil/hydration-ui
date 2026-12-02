import { WalletProviderType } from "@/config/providers"
import { NotInstalledError } from "@/utils/errors"
import { BaseBitcoinWallet } from "@/wallets/BaseBitcoinWallet"
import { BaseEIP1193Wallet } from "@/wallets/BaseEIP1193Wallet"
import { BaseSolanaWallet } from "@/wallets/BaseSolanaWallet"
import { BaseSuiWallet } from "@/wallets/BaseSuiWallet"

import logo from "./logo.png"

export class OKXWallet extends BaseEIP1193Wallet {
  provider = WalletProviderType.OKXWallet
  accessor = "com.okex.wallet"
  title = "OKX Wallet"
  installUrl = "https://web3.okx.com/download"
  logo = logo
}

export class OKXWalletSol extends BaseSolanaWallet {
  provider = WalletProviderType.OKXWalletSol
  accessor = "OKX Wallet"
  title = "OKX Wallet"
  installUrl = "https://web3.okx.com/download"
  logo = logo
}

export class OKXWalletSui extends BaseSuiWallet {
  provider = WalletProviderType.OKXWalletSui
  accessor = "OKX Wallet"
  title = "OKX Wallet"
  installUrl = "https://web3.okx.com/download"
  logo = logo
}

// OKX gives no choice of address type: whichever the user has selected,
// taproot included, which the payout accepts
export class OKXWalletBtc extends BaseBitcoinWallet {
  provider = WalletProviderType.OKXWalletBtc
  title = "OKX Wallet"
  installUrl = "https://web3.okx.com/download"
  logo = logo

  get installed() {
    return !!window.okxwallet?.bitcoin
  }

  protected async readAddresses(approve: boolean) {
    const bitcoin = window.okxwallet?.bitcoin
    if (!bitcoin) throw new NotInstalledError(this)
    if (!approve) return bitcoin.getAccounts()

    const { address } = await bitcoin.connect()
    return [address]
  }
}
