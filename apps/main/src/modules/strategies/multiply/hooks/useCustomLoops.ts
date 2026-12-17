import { create } from "zustand"
import { persist } from "zustand/middleware"

import {
  findLoopGroup,
  findPairByAssets,
  getOpenDebts,
  isOfferedInGroup,
  isSimpleLoop,
  LOOP_GROUPS,
  MULTIPLY_PAIRS,
} from "@/modules/strategies/multiply/config/pairs"
import { useLooper } from "@/modules/strategies/multiply/hooks/useLooperFactory"
import { useLoopOptions } from "@/modules/strategies/multiply/hooks/useLoopOptions"
import { useLoopBuilder } from "@/modules/strategies/multiply/hooks/useMultiplyPairMetrics"
import { sortDebtLoops } from "@/modules/strategies/multiply/utils/loops"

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

// One list per browser, shared by every wallet: a loop is a market
// preference, not account data. Kept in creation order.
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

/**
 * One row per group, as its best pair (the first pair while the options
 * load), then the saved custom loops in creation order.
 */
export const useMultiplyPairs = () => {
  const loops = useCustomLoopsStore((s) => s.loops)
  const { build } = useLoopBuilder()
  const { options } = useLoopOptions()
  const { mode } = useLooper()
  const isSimple = mode === "simple"

  const groups = LOOP_GROUPS.flatMap((g) => {
    const [c, d] = [g.collaterals[0]!, getOpenDebts(g)[0]!]
    if (isSimple && !isSimpleLoop(c, d)) return []
    const best = sortDebtLoops(
      options?.filter((o) =>
        isOfferedInGroup(g, o.pair.collateralAssetId, o.pair.debtAssetId),
      ) ?? [],
    )[0]
    const pair =
      best?.pair ?? findPairByAssets(MULTIPLY_PAIRS, c, d) ?? build(c, d)
    return pair ? [pair] : []
  })

  const custom = loops.flatMap((l) => {
    if (isSimple) return []
    if (findLoopGroup(l.collateralAssetId, l.debtAssetId)) return []
    const pair = build(l.collateralAssetId, l.debtAssetId)
    return pair ? [pair] : []
  })

  return [...groups, ...custom]
}
