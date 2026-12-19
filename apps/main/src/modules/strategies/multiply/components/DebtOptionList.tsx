import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { MultiplyOptionRow } from "@/modules/strategies/multiply/components/MultiplyOptionRow"
import { SOptionTable } from "@/modules/strategies/multiply/components/MultiplyOptionRow.styled"
import { NoMatches } from "@/modules/strategies/multiply/components/NoMatches"
import { PairRiskIndicator } from "@/modules/strategies/multiply/components/PairRiskIndicator"
import { StepList } from "@/modules/strategies/multiply/components/StepList"
import { type StepSearchProps } from "@/modules/strategies/multiply/components/StepList.utils"
import { type LoopOption } from "@/modules/strategies/multiply/hooks/useLoopOptions"
import { useOptionCells } from "@/modules/strategies/multiply/hooks/useOptionCells"
import { useSearchedOptions } from "@/modules/strategies/multiply/hooks/useSearchedOptions"
import { getShownLeverage } from "@/modules/strategies/multiply/utils/trade"

type DebtOptionListProps<T extends LoopOption> = StepSearchProps & {
  /** one collateral's loops, in display order */
  debts: T[]
  selectedId: string | null
  onSelect: (option: T) => void
}

/** Search + one collateral's loops: Asset | Risk | Max APY | Max leverage. */
export const DebtOptionList = <T extends LoopOption>({
  debts,
  selectedId,
  onSelect,
  search,
  onSearch,
}: DebtOptionListProps<T>) => {
  const { t } = useTranslation(["strategies", "common"])
  const display = useResolveAssetDisplay()
  const cells = useOptionCells()
  const shown = useSearchedOptions(
    debts,
    (c) => c.pair.debtAssetId,
    search.phrase,
  )

  return (
    <StepList search={search} onSearch={onSearch}>
      <SOptionTable size="compact">
        <TableHeader>
          <TableRow>
            <TableHead>{t("common:asset")}</TableHead>
            <TableHead>{t("multiply.risk.column")}</TableHead>
            <TableHead sx={{ textAlign: "end" }}>
              {t("cards.multiply.maxApy")}
            </TableHead>
            <TableHead sx={{ textAlign: "end" }}>
              {t("cards.multiply.maxLeverageShort")}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((c) => (
            <MultiplyOptionRow
              key={c.pair.slug}
              selected={selectedId === c.pair.debtAssetId}
              disabled={c.unavailable}
              onSelect={() => onSelect(c)}
            >
              {cells.asset(c.pair.debtAssetId, c.reason)}
              {c.unavailable ? (
                <>
                  <TableCell />
                  <TableCell />
                  <TableCell />
                </>
              ) : (
                <>
                  <TableCell>
                    {c.risk && (
                      <PairRiskIndicator
                        risk={c.risk}
                        collateral={display(c.pair.collateralAssetId).symbol}
                        debt={display(c.pair.debtAssetId).symbol}
                        hf={c.data.maxLeverageHf}
                      />
                    )}
                  </TableCell>
                  {cells.apy(c.maxNetApy)}
                  {cells.leverage(getShownLeverage(c.pair, c.data.maxLeverage))}
                </>
              )}
            </MultiplyOptionRow>
          ))}
          {!shown.length && <NoMatches search={search} colSpan={4} />}
        </TableBody>
      </SOptionTable>
    </StepList>
  )
}
