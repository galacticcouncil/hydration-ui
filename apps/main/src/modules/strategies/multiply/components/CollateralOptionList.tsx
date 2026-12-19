import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { MultiplyOptionRow } from "@/modules/strategies/multiply/components/MultiplyOptionRow"
import { SOptionTable } from "@/modules/strategies/multiply/components/MultiplyOptionRow.styled"
import { NoMatches } from "@/modules/strategies/multiply/components/NoMatches"
import { StepList } from "@/modules/strategies/multiply/components/StepList"
import { type StepSearchProps } from "@/modules/strategies/multiply/components/StepList.utils"
import { type CollateralOption } from "@/modules/strategies/multiply/hooks/useLoopOptions"
import { useOptionCells } from "@/modules/strategies/multiply/hooks/useOptionCells"
import { useSearchedOptions } from "@/modules/strategies/multiply/hooks/useSearchedOptions"
import { getShownLeverage } from "@/modules/strategies/multiply/utils/trade"

type CollateralOptionListProps = StepSearchProps & {
  collaterals: CollateralOption[]
  selectedId: string | null
  onSelect: (collateralAssetId: string) => void
}

/** Search + one row per collateral: Asset | Best max APY | Max leverage. */
export const CollateralOptionList: React.FC<CollateralOptionListProps> = ({
  collaterals,
  selectedId,
  onSelect,
  search,
  onSearch,
}) => {
  const { t } = useTranslation(["strategies", "common"])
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
              {t("multiply.custom.bestApy")}
            </TableHead>
            <TableHead sx={{ textAlign: "end" }}>
              {t("cards.multiply.maxLeverageShort")}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map(({ collateralAssetId, valid, best, reason }) => (
            <MultiplyOptionRow
              key={collateralAssetId}
              selected={selectedId === collateralAssetId}
              disabled={!best}
              onSelect={() => onSelect(collateralAssetId)}
            >
              {cells.asset(
                collateralAssetId,
                best ? null : (reason ?? t("multiply.custom.cantLoop")),
              )}
              {best ? (
                <>
                  {cells.apy(best.maxNetApy)}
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
            </MultiplyOptionRow>
          ))}
          {!shown.length && <NoMatches search={search} colSpan={3} />}
        </TableBody>
      </SOptionTable>
    </StepList>
  )
}
