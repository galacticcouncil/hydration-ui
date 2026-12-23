import { Text } from "@galacticcouncil/ui/components"
import { getToken, pxToRem } from "@galacticcouncil/ui/utils"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { PickerModal } from "@/modules/strategies/looper/components/LoopPicker/PickerModal"
import { sortAvailableFirst } from "@/modules/strategies/looper/components/LoopPicker/PickerModal.utils"
import { PriceChange } from "@/modules/strategies/looper/components/LoopPicker/PriceChange"
import { PriceSparkline } from "@/modules/strategies/looper/components/LoopPicker/PriceSparkline"
import { type LoopOption } from "@/modules/strategies/looper/hooks/useLoopOptions"
import { useSearchedOptions } from "@/modules/strategies/looper/hooks/useSearchedOptions"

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
  const [search, setSearch] = useState("")
  const shown = useSearchedOptions(debts, (c) => c.pair.debtAssetId, search)

  return (
    <PickerModal
      title={title ?? t("looper.select.debt.title")}
      columns={[
        { label: t("common:asset") },
        { label: t("common:price"), numeric: true },
        { label: t("common:chart.priceChange.7d"), numeric: true },
        { label: t("looper.select.debt.last7Days"), numeric: true },
      ]}
      grid={`minmax(0, 1fr) ${pxToRem(80)} ${pxToRem(56)} ${pxToRem(92)}`}
      items={sortAvailableFirst(
        shown.map((c) => ({
          key: c.pair.slug,
          assetId: c.pair.debtAssetId,
          reason: c.unavailable
            ? (c.reason ?? t("looper.custom.cantLoop"))
            : null,
          cells: [
            <Text
              key="price"
              fs="p5"
              fw={500}
              align="right"
              color={getToken("text.high")}
            >
              {t("common:currency", { value: c.debtReserve.priceInUsd })}
            </Text>,
            <PriceChange key="change" assetId={c.pair.debtAssetId} />,
            <PriceSparkline key="sparkline" assetId={c.pair.debtAssetId} />,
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
