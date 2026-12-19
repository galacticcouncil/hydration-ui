import {
  AssetLabel,
  Box,
  ScrollArea,
  SearchInput,
  Stack,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useRef } from "react"
import { useTranslation } from "react-i18next"

import { AssetLabelFullContainer } from "@/components/AssetLabelFull"
import { AssetLogo } from "@/components/AssetLogo"
import { useFilteredSearchAssets } from "@/components/AssetSelectModal/AssetSelectModal.utils"
import { SearchEmptyState } from "@/components/EmptyState"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { MultiplyOptionRow } from "@/modules/strategies/multiply/components/MultiplyOptionRow"
import { SOptionTable } from "@/modules/strategies/multiply/components/MultiplyOptionRow.styled"
import { apyColor } from "@/modules/strategies/multiply/components/MultiplyStat"
import { PairRiskIndicator } from "@/modules/strategies/multiply/components/PairRiskIndicator"
import {
  type CollateralOption,
  type LoopOption,
} from "@/modules/strategies/multiply/hooks/useLoopOptions"
import { getShownLeverage } from "@/modules/strategies/multiply/utils/trade"
import { bySearchMatch } from "@/utils/sort"

export type StepSearch = {
  phrase: string
  /** the list's height before searching, held so the modal doesn't move while typing */
  listHeight: number
}

export const NO_SEARCH: StepSearch = { phrase: "", listHeight: 0 }

type SearchProps = {
  search: StepSearch
  onSearch: (search: StepSearch) => void
}

type CollateralOptionListProps = SearchProps & {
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
            <TableHead sx={NUMERIC}>{t("multiply.custom.bestApy")}</TableHead>
            <TableHead sx={NUMERIC}>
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

type DebtOptionListProps<T extends LoopOption> = SearchProps & {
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
            <TableHead sx={NUMERIC}>{t("cards.multiply.maxApy")}</TableHead>
            <TableHead sx={NUMERIC}>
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

const NUMERIC = { textAlign: "end" } as const

const useOptionCells = () => {
  const { t } = useTranslation(["strategies", "common"])
  const display = useResolveAssetDisplay()

  return {
    asset: (id: string, reason: string | null) => (
      <TableCell>
        <AssetLabelFullContainer>
          <AssetLogo id={display(id).logoId} size="small" />
          <Stack gap="xs">
            <AssetLabel symbol={display(id).symbol} />
            {reason && (
              <Text fs="p6" color={getToken("text.low")}>
                {reason}
              </Text>
            )}
          </Stack>
        </AssetLabelFullContainer>
      </TableCell>
    ),
    apy: (value: number | null) => (
      <TableCell sx={NUMERIC}>
        <Text fs="p4" fw={600} color={apyColor(value)}>
          {value === null ? "—" : t("common:percent", { value: value * 100 })}
        </Text>
      </TableCell>
    ),
    leverage: (value: number) => (
      <TableCell sx={NUMERIC}>
        <Text fs="p4" fw={600}>
          {t("cards.multiply.leverage", { value })}
        </Text>
      </TableCell>
    ),
  }
}

const NoMatches = ({
  search: { phrase },
  colSpan,
}: {
  search: StepSearch
  colSpan: number
}) =>
  phrase.trim() && (
    <TableRow>
      <TableCell colSpan={colSpan} sx={{ textAlign: "center" }}>
        <SearchEmptyState searchPhrase={phrase.trim()} />
      </TableCell>
    </TableRow>
  )

/** The options whose displayed asset matches, closest first; ties keep their order. */
export const useSearchedOptions = <T,>(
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

const StepList: React.FC<SearchProps & { children: React.ReactNode }> = ({
  search,
  onSearch,
  children,
}) => {
  const { t } = useTranslation("common")
  const listRef = useRef<HTMLDivElement>(null)

  return (
    <>
      <Box px="var(--modal-content-padding)" pb="base">
        <SearchInput
          customSize="small"
          aria-label={t("search.placeholder.assets")}
          placeholder={t("search.placeholder.assets")}
          value={search.phrase}
          onChange={(e) =>
            onSearch({
              phrase: e.target.value,
              listHeight: search.phrase
                ? search.listHeight
                : (listRef.current?.offsetHeight ?? 0),
            })
          }
        />
      </Box>
      <ScrollArea sx={{ height: "auto" }}>
        <Box
          ref={listRef}
          maxHeight={LIST_MAX_HEIGHT}
          sx={{
            minHeight: search.phrase
              ? LIST_MAX_HEIGHT.map(
                  (max) => `min(${search.listHeight}px, ${max})`,
                )
              : undefined,
          }}
        >
          {children}
        </Box>
      </ScrollArea>
    </>
  )
}

// the rest of the modal, search row included
const LIST_MAX_HEIGHT = ["calc(100dvh - 320px)", "calc(75dvh - 320px)"]
