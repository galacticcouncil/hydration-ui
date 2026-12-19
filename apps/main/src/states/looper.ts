import { createZustandStorage } from "@galacticcouncil/utils"
import * as z from "zod/v4"
import { create } from "zustand"
import { persist } from "zustand/middleware"

const savedAccountSchema = z.object({
  count: z.number(),
  hasRewards: z.boolean(),
})

/** Looper UI state that survives a reload; settings live in looperSettings. */
const looperSchema = z.object({
  positionsExpanded: z.boolean(),
  // what the last load found, by `factory:evmAddress`, so a returning visit
  // can lay the positions card out before its data arrives
  accounts: z.record(z.string(), savedAccountSchema),
})

type LooperState = z.infer<typeof looperSchema>
export type SavedLooperAccount = z.infer<typeof savedAccountSchema>

const defaultState: LooperState = { positionsExpanded: true, accounts: {} }

export const EMPTY_SAVED_ACCOUNT: SavedLooperAccount = {
  count: 0,
  hasRewards: false,
}

export const useLooperStore = create<
  LooperState & {
    setPositionsExpanded: (expanded: boolean) => void
    saveAccount: (key: string, saved: Partial<SavedLooperAccount>) => void
  }
>()(
  persist(
    (set) => ({
      ...defaultState,
      setPositionsExpanded: (positionsExpanded) => set({ positionsExpanded }),
      saveAccount: (key, saved) =>
        set((s) => {
          const prev = s.accounts[key] ?? EMPTY_SAVED_ACCOUNT
          const next = { ...prev, ...saved }
          if (next.count === prev.count && next.hasRewards === prev.hasRewards)
            return s
          return { accounts: { ...s.accounts, [key]: next } }
        }),
    }),
    createZustandStorage({
      name: "looper",
      version: 2,
      schema: looperSchema,
      defaultState,
      // v1 had only positionsExpanded
      migrate: (persisted) => ({
        ...defaultState,
        ...(persisted as Partial<LooperState>),
      }),
    }),
  ),
)
