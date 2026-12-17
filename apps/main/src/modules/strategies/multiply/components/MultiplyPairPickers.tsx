import { Search } from "@galacticcouncil/ui/assets/icons"
import {
  AssetLabel,
  Box,
  Flex,
  Input,
  Modal,
  ModalBody,
  ModalHeader,
  Text,
  VirtualizedList,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import Big from "big.js"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { useMeasure } from "react-use"

import { useAccountBalances } from "@/api/balances"
import { AssetLogo } from "@/components/AssetLogo"
import { SearchEmptyState } from "@/components/EmptyState"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { useSearchedOptions } from "@/modules/strategies/multiply/components/LoopOptionLists"
import { SPickerRow } from "@/modules/strategies/multiply/components/MultiplyPairPickers.styled"
import { apyColor } from "@/modules/strategies/multiply/components/MultiplyStat"
import { PairRiskIndicator } from "@/modules/strategies/multiply/components/PairRiskIndicator"
import {
  type CollateralOption,
  type LoopOption,
} from "@/modules/strategies/multiply/hooks/useLoopOptions"
import { getShownLeverage } from "@/modules/strategies/multiply/utils/trade"
import { useAssets } from "@/providers/assetsProvider"
import { useAssetsPrice } from "@/states/displayAsset"
import { scaleHuman } from "@/utils/formatting"

// same row height as the trade page's asset select
const ROW_HEIGHT = 50

type Column = { label: string; numeric?: boolean }

type PickerItem = {
  key: string
  assetId: string
  /** set when the item can't be picked: shown faded, with this status badge on the right */
  reason: string | null
  cells: React.ReactNode[]
}

type PickerModalProps = {
  title: string
  columns: Column[]
  /** grid-template-columns of the header and every row */
  grid: string
  items: PickerItem[]
  selectedId: string
  search: string
  onSearch: (phrase: string) => void
  onSelect: (item: PickerItem) => void
  onClose: () => void
}

/** The trade page's asset select layout, with loop columns: available first, unavailable faded below. */
const PickerModal: React.FC<PickerModalProps> = ({
  title,
  columns,
  grid,
  items,
  selectedId,
  search,
  onSearch,
  onSelect,
  onClose,
}) => {
  const { t } = useTranslation(["common", "strategies"])
  const display = useResolveAssetDisplay()
  const [ref, { height }] = useMeasure<HTMLDivElement>()
  const maxVisibleItems = Math.floor((height * 0.85) / ROW_HEIGHT)

  return (
    <Modal ref={ref} variant="popup" open onOpenChange={onClose}>
      <ModalHeader
        title={title}
        customTitle={
          <Input
            autoFocus
            placeholder={t("search.placeholder.assets")}
            aria-label={t("search.placeholder.assets")}
            customSize="medium"
            iconStart={Search}
            variant="embedded"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            sx={{ flexGrow: 1, px: 0, my: "var(--modal-content-inset)" }}
          />
        }
      />
      <ModalBody scrollable={false} noPadding>
        <SPickerRow grid={grid} pt="m" pb="s">
          {columns.map(({ label, numeric }) => (
            <Text
              key={label}
              fs="p5"
              fw={400}
              color={getToken("text.medium")}
              align={numeric ? "right" : undefined}
            >
              {label}
            </Text>
          ))}
        </SPickerRow>
        {items.length ? (
          <VirtualizedList
            items={items}
            maxVisibleItems={[maxVisibleItems, 10]}
            itemSize={ROW_HEIGHT}
            getItemKey={(index) => items[index]!.key}
            renderItem={(item) => {
              const disabled = !!item.reason
              const select = () => !disabled && onSelect(item)
              return (
                <SPickerRow
                  grid={grid}
                  bordered
                  role="option"
                  tabIndex={disabled ? -1 : 0}
                  aria-selected={item.assetId === selectedId}
                  aria-disabled={disabled}
                  onClick={select}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" && e.key !== " ") return
                    e.preventDefault()
                    select()
                  }}
                >
                  <Flex align="center" gap="s" minWidth={0}>
                    <AssetLogo id={display(item.assetId).logoId} />
                    <AssetLabel symbol={display(item.assetId).symbol} />
                  </Flex>
                  {item.reason ? (
                    <Flex justify="flex-end" sx={{ gridColumn: "2 / -1" }}>
                      <Text fs="p5" color={getToken("text.medium")}>
                        {item.reason}
                      </Text>
                    </Flex>
                  ) : (
                    item.cells
                  )}
                </SPickerRow>
              )
            }}
          />
        ) : (
          <Box px="var(--modal-content-padding)">
            <SearchEmptyState searchPhrase={search.trim()} />
          </Box>
        )}
      </ModalBody>
    </Modal>
  )
}

const useCells = () => {
  const { t } = useTranslation(["strategies", "common"])
  return {
    apy: (value: number | null) => (
      <Text key="apy" fs="p4" fw={600} align="right" color={apyColor(value)}>
        {value === null ? "—" : t("common:percent", { value: value * 100 })}
      </Text>
    ),
    leverage: (value: number) => (
      <Text key="leverage" fs="p4" fw={600} align="right">
        {t("cards.multiply.leverage", { value })}
      </Text>
    ),
  }
}

type CollateralPickerModalProps = {
  title?: string
  collaterals: CollateralOption[]
  selectedId: string
  onSelect: (collateralAssetId: string) => void
  onClose: () => void
}

export const CollateralPickerModal: React.FC<CollateralPickerModalProps> = ({
  title,
  collaterals,
  selectedId,
  onSelect,
  onClose,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const display = useResolveAssetDisplay()
  const { getTransferableBalance } = useAccountBalances()
  const { getRelatedAToken } = useAssets()
  const { getAssetPrice } = useAssetsPrice(
    collaterals.map((c) => c.collateralAssetId),
  )
  const [search, setSearch] = useState("")

  // biggest balance by value first, like the trade page; search then reorders by match
  const byBalance = collaterals
    .map((c) => {
      // the wallet plus the transferable money-market supply, as the form's
      // balance; an aToken has its reserve's decimals
      const aToken = getRelatedAToken(c.collateralAssetId)
      const balance = scaleHuman(
        getTransferableBalance(c.collateralAssetId) +
          (aToken ? getTransferableBalance(aToken.id) : 0n),
        display(c.collateralAssetId).decimals,
      )
      const { price, isValid } = getAssetPrice(c.collateralAssetId)
      return {
        ...c,
        balance,
        balanceDisplay: isValid ? Big(price).times(balance).toNumber() : 0,
      }
    })
    .sort((a, b) => b.balanceDisplay - a.balanceDisplay)
  const shown = useSearchedOptions(
    byBalance,
    (c) => c.collateralAssetId,
    search,
  )

  return (
    <PickerModal
      title={title ?? t("multiply.select.collateral.title")}
      columns={[
        { label: t("common:asset") },
        { label: t("common:balance"), numeric: true },
      ]}
      grid="minmax(0, 1fr) auto"
      items={sortAvailableFirst(
        shown.map(
          ({ collateralAssetId, best, reason, balance, balanceDisplay }) => ({
            key: collateralAssetId,
            assetId: collateralAssetId,
            reason: best ? null : (reason ?? t("multiply.custom.cantLoop")),
            cells: [
              <Flex key="balance" direction="column" align="flex-end">
                <Text fs="p4" fw={500} color={getToken("text.high")}>
                  {t("common:number", { value: balance })}
                </Text>
                <Text fs="p6" fw={400} color={getToken("text.medium")}>
                  {t("common:currency", { value: balanceDisplay })}
                </Text>
              </Flex>,
            ],
          }),
        ),
      )}
      selectedId={selectedId}
      search={search}
      onSearch={setSearch}
      onSelect={(item) => {
        onSelect(item.assetId)
        onClose()
      }}
      onClose={onClose}
    />
  )
}

type DebtPickerModalProps = {
  title?: string
  debts: LoopOption[]
  selectedId: string
  onSelect: (debtAssetId: string) => void
  onClose: () => void
}

export const DebtPickerModal: React.FC<DebtPickerModalProps> = ({
  title,
  debts,
  selectedId,
  onSelect,
  onClose,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const display = useResolveAssetDisplay()
  const cells = useCells()
  const [search, setSearch] = useState("")
  const shown = useSearchedOptions(debts, (c) => c.pair.debtAssetId, search)

  return (
    <PickerModal
      title={title ?? t("multiply.select.debt.title")}
      columns={[
        { label: t("common:asset") },
        { label: t("multiply.risk.column") },
        { label: t("cards.multiply.maxApy"), numeric: true },
        { label: t("cards.multiply.maxLeverageShort"), numeric: true },
      ]}
      grid="minmax(0, 1fr) 56px 80px 80px"
      items={sortAvailableFirst(
        shown.map((c) => ({
          key: c.pair.slug,
          assetId: c.pair.debtAssetId,
          reason: c.unavailable
            ? (c.reason ?? t("multiply.custom.cantLoop"))
            : null,
          cells: [
            <Box key="risk">
              {c.risk && (
                <PairRiskIndicator
                  risk={c.risk}
                  collateral={display(c.pair.collateralAssetId).symbol}
                  debt={display(c.pair.debtAssetId).symbol}
                  hf={c.data.maxLeverageHf}
                />
              )}
            </Box>,
            cells.apy(c.maxNetApy),
            cells.leverage(getShownLeverage(c.pair, c.data.maxLeverage)),
          ],
        })),
      )}
      selectedId={selectedId}
      search={search}
      onSearch={setSearch}
      onSelect={(item) => {
        onSelect(item.assetId)
        onClose()
      }}
      onClose={onClose}
    />
  )
}

// stable: search order is kept within each group
const sortAvailableFirst = (items: PickerItem[]) =>
  items.toSorted((a, b) => Number(!!a.reason) - Number(!!b.reason))
