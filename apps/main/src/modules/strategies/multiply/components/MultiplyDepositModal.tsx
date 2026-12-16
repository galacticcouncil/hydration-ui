import {
  Box,
  Modal,
  ModalBody,
  ModalHeader,
} from "@galacticcouncil/ui/components"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { LoopGroupTitle } from "@/modules/strategies/multiply/components/LoopGroupIcon"
import { MultiplyOpenForm } from "@/modules/strategies/multiply/components/MultiplyOpenForm"
import {
  findLoopGroup,
  isNamedGroup,
  type MultiplyPair,
} from "@/modules/strategies/multiply/config/pairs"
import { useLoopSelection } from "@/modules/strategies/multiply/hooks/useLoopSelection"

type MultiplyDepositModalProps = {
  pair: MultiplyPair | null
  onClose: () => void
}

export const MultiplyDepositModal: React.FC<MultiplyDepositModalProps> = ({
  pair,
  onClose,
}) => (
  <Modal variant="popup" open={!!pair} onOpenChange={onClose}>
    {/* mounted per open, so the selection starts from the clicked row */}
    {pair && <MultiplyDepositContent initial={pair} onClose={onClose} />}
  </Modal>
)

type MultiplyDepositContentProps = {
  initial: MultiplyPair
  onClose: () => void
}

const MultiplyDepositContent: React.FC<MultiplyDepositContentProps> = ({
  initial,
  onClose,
}) => {
  const { t } = useTranslation("strategies")
  const display = useResolveAssetDisplay()
  const [requested, setRequested] = useState({
    collateral: initial.collateralAssetId,
    debt: initial.debtAssetId,
  })
  const { pair, selected } = useLoopSelection(requested, [])
  const [isSwapStep, setIsSwapStep] = useState(false)
  const [isSwapPending, setIsSwapPending] = useState(false)
  const group = findLoopGroup(pair.collateralAssetId, pair.debtAssetId)
  const named = isNamedGroup(group) ? group : null

  const title = named
    ? t("multiply.open.groupModalTitle", {
        group: t(`multiply.group.${named.name}`),
      })
    : t("multiply.open.modalTitle", {
        pair: `${display(pair.collateralAssetId).symbol}/${display(pair.debtAssetId).symbol}`,
      })

  return (
    <>
      {isSwapStep ? (
        <ModalHeader
          title={t("multiply.swap.title", {
            symbol: display(pair.collateralAssetId).symbol,
          })}
          onBack={isSwapPending ? undefined : () => setIsSwapStep(false)}
        />
      ) : (
        <ModalHeader
          title={title}
          customTitle={
            named && <LoopGroupTitle name={named.name} title={title} />
          }
        />
      )}
      <ModalBody scrollable={false} noPadding>
        <Box px="xl" position="relative">
          <MultiplyOpenForm
            key={pair.collateralAssetId}
            pair={pair}
            metrics={selected.data}
            risk={selected.risk}
            collateralReserve={selected.collateralReserve}
            debtReserve={selected.debtReserve}
            onPairChange={(collateral, debt) =>
              setRequested({ collateral, debt })
            }
            onSuccess={onClose}
            restrictToGroup
            swapStep={isSwapStep}
            onSwapStepChange={setIsSwapStep}
            onSwapPendingChange={setIsSwapPending}
          />
        </Box>
      </ModalBody>
    </>
  )
}
