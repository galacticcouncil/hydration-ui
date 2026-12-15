export enum WalletProviderType {
  AlephZero = "aleph-zero",
  BackpackSol = "backpack-sol",
  BackpackSui = "backpack-sui",
  BraveWallet = "bravewallet",
  BraveWalletSol = "bravewallet-sol",
  Enkrypt = "enkrypt",
  EnkryptBtc = "enkrypt-btc",
  EthereumWalletsNear = "ethereum-wallets-near",
  ExternalWallet = "external",
  FearlessWallet = "fearless-wallet",
  HotWalletNear = "hot-wallet-near",
  IntearWallet = "intear-wallet",
  LedgerNear = "ledger-near",
  MantaWallet = "manta-wallet-js",
  MetaMask = "metamask",
  MetaMaskBtc = "metamask-btc",
  MetaMaskSol = "metamask-sol",
  MeteorWallet = "meteor-wallet",
  NoirWallet = "noir-wallet",
  NovaWallet = "nova-wallet",
  NovaWalletEvm = "nova-wallet-evm",
  NovaWalletH160 = "nova-wallet-h160",
  OKXWallet = "okx-wallet",
  OKXWalletBtc = "okx-wallet-btc",
  OKXWalletSol = "okx-wallet-sol",
  OKXWalletSui = "okx-wallet-sui",
  Phantom = "phantom",
  PhantomBtc = "phantom-btc",
  PhantomSui = "phantom-sui",
  PolkadotJS = "polkadot-js",
  Polkagate = "polkagate",
  RabbyWallet = "rabby-wallet",
  Solflare = "solflare",
  SubwalletEvm = "subwallet-evm",
  SubwalletH160 = "subwallet-h160",
  Subwallet = "subwallet",
  Talisman = "talisman",
  TalismanEvm = "talisman-evm",
  TalismanH160 = "talisman-h160",
  TalismanSol = "talisman-sol",
  TrustWalletBtc = "trustwallet-btc",
  TrustWalletSol = "trustwallet-sol",
  Slush = "slush",
  Suiet = "suiet",
  WalletConnect = "walletconnect",
  Multisig = "multisig",
}

export const isWalletProviderType = (
  provider: string,
): provider is WalletProviderType => {
  return Object.values(WalletProviderType).includes(
    provider as WalletProviderType,
  )
}

export const EVM_PROVIDERS: WalletProviderType[] = [
  WalletProviderType.MetaMask,
  WalletProviderType.OKXWallet,
  WalletProviderType.NovaWalletEvm,
  WalletProviderType.TalismanEvm,
  WalletProviderType.SubwalletEvm,
  WalletProviderType.BraveWallet,
  WalletProviderType.RabbyWallet,
  WalletProviderType.WalletConnect,
]

export const SUBSTRATE_PROVIDERS: WalletProviderType[] = [
  WalletProviderType.PolkadotJS,
  WalletProviderType.Talisman,
  WalletProviderType.Subwallet,
  WalletProviderType.Enkrypt,
  WalletProviderType.NovaWallet,
  WalletProviderType.MantaWallet,
  WalletProviderType.FearlessWallet,
  WalletProviderType.Polkagate,
  WalletProviderType.AlephZero,
  WalletProviderType.WalletConnect,
]

export const SUBSTRATE_H160_PROVIDERS: WalletProviderType[] = [
  WalletProviderType.TalismanH160,
  WalletProviderType.SubwalletH160,
  WalletProviderType.NovaWalletH160,
]

export const SOLANA_PROVIDERS: WalletProviderType[] = [
  WalletProviderType.Phantom,
  WalletProviderType.Solflare,
  WalletProviderType.TrustWalletSol,
  WalletProviderType.OKXWalletSol,
  WalletProviderType.MetaMaskSol,
  WalletProviderType.BackpackSol,
  WalletProviderType.TalismanSol,
  WalletProviderType.BraveWalletSol,
]

export const SUI_PROVIDERS: WalletProviderType[] = [
  WalletProviderType.Suiet,
  WalletProviderType.OKXWalletSui,
  WalletProviderType.BackpackSui,
  WalletProviderType.Slush,
  WalletProviderType.PhantomSui,
]

export const NEAR_PROVIDERS: WalletProviderType[] = [
  WalletProviderType.MeteorWallet,
  WalletProviderType.HotWalletNear,
  WalletProviderType.IntearWallet,
  WalletProviderType.LedgerNear,
  WalletProviderType.EthereumWalletsNear,
]

export const ZCASH_PROVIDERS: WalletProviderType[] = [
  WalletProviderType.NoirWallet,
]

// Connected only to read a payout address
export const BITCOIN_PROVIDERS: WalletProviderType[] = [
  WalletProviderType.MetaMaskBtc,
  WalletProviderType.PhantomBtc,
  WalletProviderType.OKXWalletBtc,
  WalletProviderType.TrustWalletBtc,
  WalletProviderType.EnkryptBtc,
]

export const NOVA_WALLET_BLACKLISTED_PROVIDERS: WalletProviderType[] = [
  WalletProviderType.MetaMask,
]
