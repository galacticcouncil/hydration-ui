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
import { useTranslation } from "react-i18next"
import { useMeasure } from "react-use"

import { AssetLogo } from "@/components/AssetLogo"
import { SearchEmptyState } from "@/components/EmptyState"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { SPickerRow } from "@/modules/strategies/multiply/components/PickerModal.styled"

// same row height as the trade page's asset select
const ROW_HEIGHT = 50

type Column = { label: string; numeric?: boolean }

export type PickerItem = {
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
export const PickerModal: React.FC<PickerModalProps> = ({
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
