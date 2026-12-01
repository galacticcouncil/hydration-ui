import { EIP1193Provider } from "viem"

import { SolanaInjectedWindowProvider } from "@/types/solana"

declare global {
  interface Window {
    ethereum?: EIP1193Provider
    talismanEth?: EIP1193Provider
    SubWallet?: EIP1193Provider
    phantom?: {
      ethereum: EIP1193Provider
      solana: SolanaInjectedWindowProvider
    }
    solflare?: SolanaInjectedWindowProvider
    braveSolana?: SolanaInjectedWindowProvider
    injectedWeb3?: InjectedWeb3
    walletExtension?: { isNovaWallet?: boolean }
    // UniSat-style Bitcoin providers, read for a payout address only
    okxwallet?: {
      bitcoin?: {
        connect: () => Promise<{ address: string }>
        getAccounts: () => Promise<string[]>
      }
    }
    enkrypt?: {
      providers?: {
        bitcoin?: {
          requestAccounts: () => Promise<string[]>
          getAccounts: () => Promise<string[]>
        }
      }
    }
  }
}
