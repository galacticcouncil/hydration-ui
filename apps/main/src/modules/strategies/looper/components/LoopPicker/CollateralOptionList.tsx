import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { LooperOptionRow } from "@/modules/strategies/looper/components/LoopPicker/LooperOptionRow"
import { SOptionTable } from "@/modules/strategies/looper/components/LoopPicker/LooperOptionRow.styled"
import { NoMatches } from "@/modules/strategies/looper/components/LoopPicker/NoMatches"
import { StepList } from "@/modules/strategies/looper/components/LoopPicker/StepList"
import { type StepSearchProps } from "@/modules/strategies/looper/components/LoopPicker/StepList.utils"
import { type CollateralOption } from "@/modules/strategies/looper/hooks/useLoopOptions"
import { useOptionCells } from "@/modules/strategies/looper/hooks/useOptionCells"
import { useSearchedOptions } from "@/modules/strategies/looper/hooks/useSearchedOptions"
import { getShownLeverage } from "@/modules/strategies/looper/utils/trade"

type CollateralOptionListProps = StepSearchProps & {
  collaterals: CollateralOption[]
  selectedId: string | null
  onSelect: (collateralAssetId: string) => void
}

export const CollateralOptionList: React.FC<CollateralOptionListProps> = ({
  collaterals,
  selectedId,
  onSelect,
  search,
  onSearch,
}) => {
  const { t } = useTranslation(["looper", "strategies", "common"])
  const cells = useOptionCells()
  const shown = useSearchedOptions(
    collaterals,
    (c) => c.collateralAssetId,
    search.phrase,
  )

  return (
    <StepList search={search} onSearch={onSearch}>
      <SOptionTable size="compact">
        <TableHeader>
          <TableRow>
            <TableHead>{t("common:asset")}</TableHead>
            <TableHead sx={{ textAlign: "end" }}>
              {t("custom.bestApy")}
            </TableHead>
            <TableHead sx={{ textAlign: "end" }}>
              {t("strategies:cards.looper.maxLeverageShort")}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map(({ collateralAssetId, valid, best, reason }) => (
            <LooperOptionRow
              key={collateralAssetId}
              selected={selectedId === collateralAssetId}
              disabled={!best}
              onSelect={() => onSelect(collateralAssetId)}
            >
              {cells.asset(
                collateralAssetId,
                best ? null : (reason ?? t("custom.cantLoop")),
              )}
              {best ? (
                <>
                  {cells.apy(
                    best.maxNetApy,
                    getShownLeverage(best.pair, best.data.maxNetApyLeverage),
                  )}
                  {cells.leverage(
                    Math.max(
                      ...valid.map((c) =>
                        getShownLeverage(c.pair, c.data.maxLeverage),
                      ),
                    ),
                  )}
                </>
              ) : (
                <>
                  <TableCell />
                  <TableCell />
                </>
              )}
            </LooperOptionRow>
          ))}
          {!shown.length && <NoMatches search={search} colSpan={3} />}
        </TableBody>
      </SOptionTable>
    </StepList>
  )
}
