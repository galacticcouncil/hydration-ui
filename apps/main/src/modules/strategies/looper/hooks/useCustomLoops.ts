import { create } from "zustand"
import { persist } from "zustand/middleware"

import { CUSTOM_LOOPS_ENABLED } from "@/modules/strategies/looper/config/constants"
import {
  findLoopGroup,
  findPairByAssets,
  getOpenDebts,
  isOfferedInGroup,
  LOOP_GROUPS,
  LOOPER_PAIRS,
} from "@/modules/strategies/looper/config/pairs"
import { useLoopBuilder } from "@/modules/strategies/looper/hooks/useLooperPairMetrics"
import { useLoopOptions } from "@/modules/strategies/looper/hooks/useLoopOptions"
import { sortDebtLoops } from "@/modules/strategies/looper/utils/loops"

export type SavedCustomLoop = {
  collateralAssetId: string
  debtAssetId: string
}

type CustomLoopsStore = {
  loops: SavedCustomLoop[]
  add: (loop: SavedCustomLoop) => void
  remove: (loop: SavedCustomLoop) => void
}

const isSame = (a: SavedCustomLoop, b: SavedCustomLoop) =>
  a.collateralAssetId === b.collateralAssetId && a.debtAssetId === b.debtAssetId

export const useCustomLoopsStore = create<CustomLoopsStore>()(
  persist(
    (set) => ({
      loops: [],
      add: (loop) =>
        set((s) =>
          s.loops.some((l) => isSame(l, loop))
            ? s
            : { loops: [...s.loops, loop] },
        ),
      remove: (loop) =>
        set((s) => ({ loops: s.loops.filter((l) => !isSame(l, loop)) })),
    }),
    { name: "multiply-custom-loops" },
  ),
)

export const useLooperPairs = () => {
  const loops = useCustomLoopsStore((s) => s.loops)
  const { build } = useLoopBuilder()
  const { options } = useLoopOptions()

  const groups = LOOP_GROUPS.flatMap((g) => {
    if (!g.enabled) return []
    const [c, d] = [g.collaterals[0]!, getOpenDebts(g)[0]!]
    const best = sortDebtLoops(
      options?.filter((o) =>
        isOfferedInGroup(g, o.pair.collateralAssetId, o.pair.debtAssetId),
      ) ?? [],
    )[0]
    const pair =
      best?.pair ?? findPairByAssets(LOOPER_PAIRS, c, d) ?? build(c, d)
    return pair ? [pair] : []
  })

  const custom = loops.flatMap((l) => {
    if (!CUSTOM_LOOPS_ENABLED) return []
    if (findLoopGroup(l.collateralAssetId, l.debtAssetId)) return []
    const pair = build(l.collateralAssetId, l.debtAssetId)
    return pair ? [pair] : []
  })

  return [...groups, ...custom]
}
