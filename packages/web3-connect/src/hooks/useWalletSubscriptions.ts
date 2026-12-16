import { useEffect } from "react"
import { difference } from "remeda"

import { WalletProviderType } from "@/config/providers"
import {
  useWeb3Connect,
  WalletProviderState,
  WalletProviderStatus,
} from "@/hooks/useWeb3Connect"
import { subscribeWalletAccounts, toStoredAccount } from "@/utils/wallet"
import { getWallet } from "@/wallets"

const subscriptions = new Map<WalletProviderType, () => void>()

const unsubscribeProvider = (type: WalletProviderType) => {
  const unsubscribe = subscriptions.get(type)
  if (!unsubscribe) return

  unsubscribe()
  subscriptions.delete(type)
}

const getConnectedTypes = ({
  providers,
  restoreStates,
}: Pick<WalletProviderState, "providers" | "restoreStates">) =>
  providers
    .filter(
      (p) =>
        p.status === WalletProviderStatus.Connected && !restoreStates[p.type],
    )
    .map((p) => p.type)

// The subscriptions are shared, and unmounting tears all of them down, so
// only the app-wide modal should run this
export const useWalletSubscriptions = (enabled = true) => {
  useEffect(() => {
    if (!enabled) return

    const unsub = useWeb3Connect.subscribe((state, prevState) => {
      const { setAccounts, setAccount, disconnect } = state

      const currentProviderTypes = getConnectedTypes(state)
      const previousProviderTypes = getConnectedTypes(prevState)

      const addedProviders = difference(
        currentProviderTypes,
        previousProviderTypes,
      )

      const removedProviders = difference(
        previousProviderTypes,
        currentProviderTypes,
      )

      for (const type of addedProviders) {
        const wallet = getWallet(type)
        // Retrying a failed restore clears its state before the wallet is enabled
        if (!wallet?.enabled || subscriptions.has(type)) continue

        const unsub = subscribeWalletAccounts(wallet, {
          onDisconnect: () => {
            unsubscribeProvider(type)
            disconnect(type)
          },
          onAccountsChange: (accounts) => {
            setAccounts(accounts.map(toStoredAccount), type)
          },
          onMainAccountChange: (mainAccount) => {
            setAccount(toStoredAccount(mainAccount))
          },
        })

        subscriptions.set(type, unsub)
      }

      for (const type of removedProviders) {
        unsubscribeProvider(type)
      }
    })

    return () => {
      unsub()
      subscriptions.forEach((unsubscribe) => unsubscribe())
      subscriptions.clear()
    }
  }, [enabled])
}
