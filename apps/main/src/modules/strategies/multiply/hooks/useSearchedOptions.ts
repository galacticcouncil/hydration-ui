import { useFilteredSearchAssets } from "@/components/AssetSelectModal/AssetSelectModal.utils"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { bySearchMatch } from "@/utils/sort"

/** The options whose displayed asset matches, closest first; ties keep their order. */
export const useSearchedOptions = <T>(
  options: T[],
  getAssetId: (option: T) => string,
  phrase: string,
) => {
  const display = useResolveAssetDisplay()
  const search = phrase.trim()
  const matches = useFilteredSearchAssets(
    options.map((option) => ({ ...display(getAssetId(option)), option })),
    search,
  )

  return (search ? matches.toSorted(bySearchMatch(search)) : matches).map(
    (match) => match.option,
  )
}
