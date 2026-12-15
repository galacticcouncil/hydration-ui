import { createZustandStorage } from "@galacticcouncil/utils"
import * as z from "zod/v4"
import { create } from "zustand"
import { persist } from "zustand/middleware"

/** Looper UI state that survives a reload; settings live in looperSettings. */
const looperSchema = z.object({
  positionsExpanded: z.boolean(),
})

type LooperState = z.infer<typeof looperSchema>

const defaultState: LooperState = { positionsExpanded: true }

export const useLooperStore = create<
  LooperState & { setPositionsExpanded: (expanded: boolean) => void }
>()(
  persist(
    (set) => ({
      ...defaultState,
      setPositionsExpanded: (positionsExpanded) => set({ positionsExpanded }),
    }),
    createZustandStorage({
      name: "looper",
      version: 1,
      schema: looperSchema,
      defaultState,
    }),
  ),
)
