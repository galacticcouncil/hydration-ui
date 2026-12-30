import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { LooperOptionRow } from "@/modules/strategies/looper/components/LoopPicker/LooperOptionRow"
import { SOptionTable } from "@/modules/strategies/looper/components/LoopPicker/LooperOptionRow.styled"
import { NoMatches } from "@/modules/strategies/looper/components/LoopPicker/NoMatches"
import { StepList } from "@/modules/strategies/looper/components/LoopPicker/StepList"
import { type StepSearchProps } from "@/modules/strategies/looper/components/LoopPicker/StepList.utils"
import { PairRiskIndicator } from "@/modules/strategies/looper/components/Shared/PairRiskIndicator"
import { type LoopOption } from "@/modules/strategies/looper/hooks/useLoopOptions"
import { useOptionCells } from "@/modules/strategies/looper/hooks/useOptionCells"
import { useSearchedOptions } from "@/modules/strategies/looper/hooks/useSearchedOptions"
import {
  getShownLeverage,
  getTradeSide,
} from "@/modules/strategies/looper/utils/trade"

type DebtOptionListProps<T extends LoopOption> = StepSearchProps & {
  debts: T[]
  selectedId: string | null
  onSelect: (option: T) => void
}

export const DebtOptionList = <T extends LoopOption>({
  debts,
  selectedId,
  onSelect,
  search,
  onSearch,
}: DebtOptionListProps<T>) => {
  const { t } = useTranslation(["looper", "strategies", "common"])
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
            <TableHead>{t("risk.columnAtMax")}</TableHead>
            <TableHead sx={{ textAlign: "end" }}>
              {t("strategies:cards.looper.maxApy")}
            </TableHead>
            <TableHead sx={{ textAlign: "end" }}>
              {t("strategies:cards.looper.maxLeverageShort")}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((c) => (
            <LooperOptionRow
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
                        isShort={getTradeSide(c.pair) === "short"}
                      />
                    )}
                  </TableCell>
                  {cells.apy(
                    c.maxNetApy,
                    getShownLeverage(c.pair, c.data.maxNetApyLeverage),
                  )}
                  {cells.leverage(getShownLeverage(c.pair, c.data.maxLeverage))}
                </>
              )}
            </LooperOptionRow>
          ))}
          {!shown.length && <NoMatches search={search} colSpan={4} />}
        </TableBody>
      </SOptionTable>
    </StepList>
  )
}
