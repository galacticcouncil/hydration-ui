import { createZustandStorage } from "@galacticcouncil/utils"
import { omit } from "remeda"
import * as z from "zod/v4"
import { create } from "zustand"
import { persist } from "zustand/middleware"

const savedAccountSchema = z.object({
  count: z.number(),
  hasRewards: z.boolean(),
})

const hexSchema = z.templateLiteral(["0x", z.string()])
// JSON has no bigint
const bigintSchema = z.string().regex(/^\d+$/)

const closedPositionSchema = z.object({
  pair: z.object({
    collateralAssetId: z.string(),
    debtAssetId: z.string(),
    collateral: hexSchema,
    debt: hexSchema,
  }),
  steps: z.array(
    z.object({
      time: z.number(),
      block: bigintSchema,
      nav: bigintSchema,
      principal: bigintSchema,
      price: bigintSchema,
      debtPrice: bigintSchema,
      nonce: bigintSchema,
      payout: z
        .object({ collateral: bigintSchema, debt: bigintSchema })
        .optional(),
      topUp: bigintSchema.optional(),
    }),
  ),
})

const looperSchema = z.object({
  positionsExpanded: z.boolean(),
  // by `factory:evmAddress`
  accounts: z.record(z.string(), savedAccountSchema),
  creationBlocks: z.record(z.string(), z.number()),
  // by address
  closedPositions: z.record(z.string(), closedPositionSchema),
})

type LooperState = z.infer<typeof looperSchema>
export type SavedLooperAccount = z.infer<typeof savedAccountSchema>
export type SavedClosedPosition = z.infer<typeof closedPositionSchema>

const defaultState: LooperState = {
  positionsExpanded: true,
  accounts: {},
  creationBlocks: {},
  closedPositions: {},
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
    saveClosedPosition: (address: string, closed: SavedClosedPosition) => void
    removeClosedPosition: (address: string) => void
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
      saveClosedPosition: (address, closed) =>
        set((s) => ({
          closedPositions: { ...s.closedPositions, [address]: closed },
        })),
      removeClosedPosition: (address) =>
        set((s) => ({ closedPositions: omit(s.closedPositions, [address]) })),
    }),
    createZustandStorage({
      name: "looper",
      version: 5,
      schema: looperSchema,
      defaultState,
      migrate: (persisted) => ({
        ...defaultState,
        ...(persisted as Partial<LooperState>),
        // some were read from a node that was behind
        creationBlocks: {},
        closedPositions: {},
      }),
    }),
  ),
)
