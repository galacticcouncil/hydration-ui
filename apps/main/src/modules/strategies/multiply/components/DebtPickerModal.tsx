import { Box, Text } from "@galacticcouncil/ui/components"
import { pxToRem } from "@galacticcouncil/ui/utils"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { PairRiskIndicator } from "@/modules/strategies/multiply/components/PairRiskIndicator"
import { PickerModal } from "@/modules/strategies/multiply/components/PickerModal"
import { sortAvailableFirst } from "@/modules/strategies/multiply/components/PickerModal.utils"
import { type LoopOption } from "@/modules/strategies/multiply/hooks/useLoopOptions"
import { useSearchedOptions } from "@/modules/strategies/multiply/hooks/useSearchedOptions"
import { apyColor } from "@/modules/strategies/multiply/utils/apy"
import { getShownLeverage } from "@/modules/strategies/multiply/utils/trade"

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
      title={title ?? t("multiply.select.debt.title")}
      columns={[
        { label: t("common:asset") },
        { label: t("multiply.risk.column") },
        { label: t("cards.multiply.maxApy"), numeric: true },
        { label: t("cards.multiply.maxLeverageShort"), numeric: true },
      ]}
      grid={`minmax(0, 1fr) ${pxToRem(56)} ${pxToRem(80)} ${pxToRem(80)}`}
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
              {t("cards.multiply.leverage", {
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
