import { WalletProviderType } from "@/config/providers"
import { BaseBitcoinStandardWallet } from "@/wallets/BaseBitcoinWallet"
import { BaseSolanaWallet } from "@/wallets/BaseSolanaWallet"

import logo from "./logo.svg"

export class TrustWalletSol extends BaseSolanaWallet {
  provider = WalletProviderType.TrustWalletSol
  accessor = "Trust"
  title = "Trust Wallet"
  installUrl = "https://trustwallet.com/download"
  logo = logo
}

export class TrustWalletBtc extends BaseBitcoinStandardWallet {
  provider = WalletProviderType.TrustWalletBtc
  accessor = "Trust"
  title = "Trust Wallet"
  installUrl = "https://trustwallet.com/download"
  logo = logo
}
