import { TableCell, TableRow } from "@galacticcouncil/ui/components"

import { SearchEmptyState } from "@/components/EmptyState"
import { type StepSearch } from "@/modules/strategies/looper/components/LoopPicker/StepList.utils"

type NoMatchesProps = {
  search: StepSearch
  colSpan: number
}

export const NoMatches: React.FC<NoMatchesProps> = ({
  search: { phrase },
  colSpan,
}) =>
  phrase.trim() && (
    <TableRow>
      <TableCell colSpan={colSpan} sx={{ textAlign: "center" }}>
        <SearchEmptyState searchPhrase={phrase.trim()} />
      </TableCell>
    </TableRow>
  )
