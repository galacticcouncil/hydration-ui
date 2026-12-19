import { Box, Text } from "@galacticcouncil/ui/components"
import { pxToRem } from "@galacticcouncil/ui/utils"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { PickerModal } from "@/modules/strategies/looper/components/LoopPicker/PickerModal"
import { sortAvailableFirst } from "@/modules/strategies/looper/components/LoopPicker/PickerModal.utils"
import { PairRiskIndicator } from "@/modules/strategies/looper/components/Shared/PairRiskIndicator"
import { type LoopOption } from "@/modules/strategies/looper/hooks/useLoopOptions"
import { useSearchedOptions } from "@/modules/strategies/looper/hooks/useSearchedOptions"
import { apyColor } from "@/modules/strategies/looper/utils/apy"
import { getShownLeverage } from "@/modules/strategies/looper/utils/trade"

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
  const [search, setSearch] = useState("")
  const shown = useSearchedOptions(debts, (c) => c.pair.debtAssetId, search)

  return (
    <PickerModal
      title={title ?? t("looper.select.debt.title")}
      columns={[
        { label: t("common:asset") },
        { label: t("looper.risk.column") },
        { label: t("cards.looper.maxApy"), numeric: true },
        { label: t("cards.looper.maxLeverageShort"), numeric: true },
      ]}
      grid={`minmax(0, 1fr) ${pxToRem(56)} ${pxToRem(80)} ${pxToRem(80)}`}
      items={sortAvailableFirst(
        shown.map((c) => ({
          key: c.pair.slug,
          assetId: c.pair.debtAssetId,
          reason: c.unavailable
            ? (c.reason ?? t("looper.custom.cantLoop"))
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
            <Text
              key="apy"
              fs="p4"
              fw={600}
              align="right"
              color={apyColor(c.maxNetApy)}
            >
              {c.maxNetApy === null
                ? t("common:notAvailable")
                : t("common:percent", { value: c.maxNetApy * 100 })}
            </Text>,
            <Text key="leverage" fs="p4" fw={600} align="right">
              {t("cards.looper.leverage", {
                value: getShownLeverage(c.pair, c.data.maxLeverage),
              })}
            </Text>,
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
