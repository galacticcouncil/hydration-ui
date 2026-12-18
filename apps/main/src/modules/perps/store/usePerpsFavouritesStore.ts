import { create } from "zustand"
import { persist } from "zustand/middleware"

type PerpsFavouritesStore = {
  /** Market symbols: `BTC` for perps, `PURR/USDC` for spot. */
  favourites: string[]
  toggle: (symbol: string) => void
}

export const usePerpsFavouritesStore = create(
  persist<PerpsFavouritesStore>(
    (set) => ({
      favourites: [],
      toggle: (symbol) =>
        set(({ favourites }) => ({
          favourites: favourites.includes(symbol)
            ? favourites.filter((favourite) => favourite !== symbol)
            : [...favourites, symbol],
        })),
    }),
    { name: "perps-favourites", version: 1 },
  ),
)
