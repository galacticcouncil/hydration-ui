import { createZustandStorage } from "@galacticcouncil/utils"
import * as z from "zod/v4"
import { create } from "zustand"
import { persist } from "zustand/middleware"

const savedAccountSchema = z.object({
  count: z.number(),
  hasRewards: z.boolean(),
})

const looperSchema = z.object({
  positionsExpanded: z.boolean(),
  // by `factory:evmAddress`
  accounts: z.record(z.string(), savedAccountSchema),
  creationBlocks: z.record(z.string(), z.number()),
})

type LooperState = z.infer<typeof looperSchema>
export type SavedLooperAccount = z.infer<typeof savedAccountSchema>

const defaultState: LooperState = {
  positionsExpanded: true,
  accounts: {},
  creationBlocks: {},
}

export const EMPTY_SAVED_ACCOUNT: SavedLooperAccount = {
  count: 0,
  hasRewards: false,
}

export const useLooperStore = create<
  LooperState & {
    setPositionsExpanded: (expanded: boolean) => void
    saveAccount: (key: string, saved: Partial<SavedLooperAccount>) => void
    saveCreationBlock: (address: string, block: number) => void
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
      saveCreationBlock: (address, block) =>
        set((s) => ({
          creationBlocks: { ...s.creationBlocks, [address]: block },
        })),
    }),
    createZustandStorage({
      name: "looper",
      version: 3,
      schema: looperSchema,
      defaultState,
      migrate: (persisted) => ({
        ...defaultState,
        ...(persisted as Partial<LooperState>),
      }),
    }),
  ),
)
