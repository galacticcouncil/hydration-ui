import { omit } from "remeda"
import { create } from "zustand"
import { persist } from "zustand/middleware"

import { ENV } from "@/config/env"
import { getDeployPreviewId } from "@/utils/deploy"

type RpcListStore = {
  rpcList: Array<{
    name?: string
    url: string
  }>
  addRpc: (url: string, name?: string) => void
  removeRpc: (url: string) => void
  renameRpc: (url: string, newName: string) => void
}

export const useRpcListStore = create<RpcListStore>()(
  persist(
    (set) => ({
      rpcList: [],
      addRpc: (url, name) =>
        set((store) => ({ rpcList: [...store.rpcList, { url, name }] })),
      removeRpc: (urlToRemove) =>
        set((store) => ({
          rpcList: store.rpcList.filter((rpc) => rpc.url !== urlToRemove),
        })),
      renameRpc: (urlToRename, name) =>
        set((store) => ({
          rpcList: store.rpcList.map((rpc) =>
            rpc.url === urlToRename ? { ...rpc, name } : rpc,
          ),
        })),
    }),
    {
      name: "rpcList",
      version: 1,
    },
  ),
)

type ProviderRpcUrlStoreState = {
  rpcUrl: string
  rpcUrlList: string[]
  updatedAt: number
  autoMode: boolean
  connectedRpcUrl: string
  isRpcConnecting: boolean
}

type ProviderRpcUrlStore = ProviderRpcUrlStoreState & {
  setRpcUrl: (rpcUrl: string | undefined) => void
  setRpcUrlList: (rpcUrlList: string[], updatedAt: number) => void
  setAutoMode: (state: boolean) => void
  setConnectedRpcUrl: (connectedRpcUrl: string) => void
  setIsRpcConnecting: (isRpcConnecting: boolean) => void
}

export const useProviderRpcUrlStore = create<ProviderRpcUrlStore>()(
  persist(
    (set) => ({
      rpcUrl: ENV.VITE_PROVIDER_URL,
      connectedRpcUrl: ENV.VITE_PROVIDER_URL,
      rpcUrlList: [],
      updatedAt: 0,
      autoMode: true,
      isRpcConnecting: false,
      setRpcUrl: (rpcUrl) => set({ rpcUrl }),
      setRpcUrlList: (rpcUrlList, updatedAt) => set({ rpcUrlList, updatedAt }),
      setAutoMode: (state) => set({ autoMode: state }),
      setConnectedRpcUrl: (connectedRpcUrl) => set({ connectedRpcUrl }),
      setIsRpcConnecting: (isRpcConnecting) => set({ isRpcConnecting }),
    }),
    {
      name: "rpcUrl",
      version: 4.2,
      partialize: omit(["rpcUrlList", "isRpcConnecting", "connectedRpcUrl"]),
    },
  ),
)

// A preview link can opt in to this testnet without changing production RPCs.
if (
  typeof window !== "undefined" &&
  (getDeployPreviewId() || import.meta.env.DEV) &&
  new URLSearchParams(window.location.search).get("rpc") === "lark0"
) {
  const rpcUrl = "wss://node0.lark.hydration.cloud"
  useProviderRpcUrlStore.setState({
    rpcUrl,
    connectedRpcUrl: rpcUrl,
    rpcUrlList: [rpcUrl],
    autoMode: false,
  })
}
