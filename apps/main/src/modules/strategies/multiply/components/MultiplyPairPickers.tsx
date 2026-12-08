import {
  Box,
  Modal,
  ModalBody,
  ModalHeader,
} from "@galacticcouncil/ui/components"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import {
  CollateralOptionList,
  DebtOptionList,
  NO_SEARCH,
} from "@/modules/strategies/multiply/components/LoopOptionLists"
import {
  type CollateralOption,
  type LoopOption,
} from "@/modules/strategies/multiply/hooks/useLoopOptions"

type PickerModalProps = {
  title: string
  onClose: () => void
  children: React.ReactNode
}

const PickerModal: React.FC<PickerModalProps> = ({
  title,
  onClose,
  children,
}) => (
  <Modal variant="popup" open onOpenChange={onClose}>
    <ModalHeader title={title} />
    <ModalBody scrollable={false} noPadding>
      <Box pt="var(--modal-content-padding)">{children}</Box>
    </ModalBody>
  </Modal>
)

type CollateralPickerModalProps = {
  collaterals: CollateralOption[]
  selectedId: string
  onSelect: (collateralAssetId: string) => void
  onClose: () => void
}

export const CollateralPickerModal: React.FC<CollateralPickerModalProps> = ({
  collaterals,
  selectedId,
  onSelect,
  onClose,
}) => {
  const { t } = useTranslation("strategies")
  const [search, setSearch] = useState(NO_SEARCH)

  return (
    <PickerModal
      title={t("multiply.select.collateral.title")}
      onClose={onClose}
    >
      <CollateralOptionList
        collaterals={collaterals}
        selectedId={selectedId}
        search={search}
        onSearch={setSearch}
        onSelect={(collateralAssetId) => {
          onSelect(collateralAssetId)
          onClose()
        }}
      />
    </PickerModal>
  )
}

type DebtPickerModalProps = {
  debts: LoopOption[]
  selectedId: string
  onSelect: (debtAssetId: string) => void
  onClose: () => void
}

export const DebtPickerModal: React.FC<DebtPickerModalProps> = ({
  debts,
  selectedId,
  onSelect,
  onClose,
}) => {
  const { t } = useTranslation("strategies")
  const [search, setSearch] = useState(NO_SEARCH)

  return (
    <PickerModal title={t("multiply.select.debt.title")} onClose={onClose}>
      <DebtOptionList
        debts={debts}
        selectedId={selectedId}
        search={search}
        onSearch={setSearch}
        onSelect={(option) => {
          onSelect(option.pair.debtAssetId)
          onClose()
        }}
      />
    </PickerModal>
  )
}
