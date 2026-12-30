import { create } from "zustand"
import { persist } from "zustand/middleware"

export type PerpsWithdrawal = {
  readonly depositAddress: string
  /** HyperCore USDC sent, human units. */
  readonly amount: string
  /** Ethereum USDC quoted to arrive, human units. */
  readonly amountOut: string
  /** When the send was signed, in ms. */
  readonly sentAt: number
  /** False when Hyperliquid's answer was lost, so the send may not have landed. */
  readonly isConfirmed: boolean
}

type PerpsWithdrawStore = {
  /** The latest withdrawal per EVM address, kept until the user starts a new one. */
  withdrawals: Record<string, PerpsWithdrawal>
  set: (address: string, withdrawal: PerpsWithdrawal) => void
  clear: (address: string) => void
}

/**
 * Persisted so a withdrawal in flight is still followed after the modal
 * closes or the page reloads: the USDC is on its way either way.
 */
export const usePerpsWithdrawStore = create(
  persist<PerpsWithdrawStore>(
    (set) => ({
      withdrawals: {},
      set: (address, withdrawal) =>
        set(({ withdrawals }) => ({
          withdrawals: { ...withdrawals, [address.toLowerCase()]: withdrawal },
        })),
      clear: (address) =>
        set(({ withdrawals }) => {
          const next = { ...withdrawals }
          delete next[address.toLowerCase()]
          return { withdrawals: next }
        }),
    }),
    { name: "perps-withdrawals", version: 1 },
  ),
)
