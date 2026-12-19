import { Flex, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import Big from "big.js"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { useAccountBalances } from "@/api/balances"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { PickerModal } from "@/modules/strategies/multiply/components/PickerModal"
import { sortAvailableFirst } from "@/modules/strategies/multiply/components/PickerModal.utils"
import { type CollateralOption } from "@/modules/strategies/multiply/hooks/useLoopOptions"
import { useSearchedOptions } from "@/modules/strategies/multiply/hooks/useSearchedOptions"
import { useAssets } from "@/providers/assetsProvider"
import { useAssetsPrice } from "@/states/displayAsset"
import { scaleHuman } from "@/utils/formatting"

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
