import {
  Box,
  Modal,
  ModalBody,
  ModalHeader,
} from "@galacticcouncil/ui/components"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { LoopGroupTitle } from "@/modules/strategies/multiply/components/LoopGroupTitle"
import { MultiplyOpenForm } from "@/modules/strategies/multiply/components/MultiplyOpenForm"
import { TradeOpenForm } from "@/modules/strategies/multiply/components/TradeOpenForm"
import { type MultiplyPair } from "@/modules/strategies/multiply/config/pairs"
import { useLoopSelection } from "@/modules/strategies/multiply/hooks/useLoopSelection"
import {
  getTradeSide,
  resolveTradePair,
} from "@/modules/strategies/multiply/utils/trade"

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
  // the Long and Short rows open on the side's default pair, not the best one
  const side = getTradeSide(initial)
  const [requested, setRequested] = useState<{
    collateral?: string
    debt?: string
  }>(
    side
      ? {}
      : { collateral: initial.collateralAssetId, debt: initial.debtAssetId },
  )
  const { pair: loop, selected } = useLoopSelection(requested, [])
  const pair = side ? resolveTradePair(side, requested) : loop
  const [isSwapStep, setIsSwapStep] = useState(false)
  const [isSwapPending, setIsSwapPending] = useState(false)

  const title = side
    ? t("multiply.open.groupModalTitle", {
        group: t(`multiply.group.${side}`),
      })
    : t("multiply.open.modalTitle", {
        pair: `${display(pair.collateralAssetId).symbol}/${display(pair.debtAssetId).symbol}`,
      })

  const formProps = {
    onPairChange: (collateral: string, debt: string) =>
      setRequested({ collateral, debt }),
    onSuccess: onClose,
    swapStep: isSwapStep,
    onSwapStepChange: setIsSwapStep,
    onSwapPendingChange: setIsSwapPending,
  }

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
          customTitle={side && <LoopGroupTitle name={side} title={title} />}
        />
      )}
      <ModalBody scrollable={false} noPadding>
        <Box px="xl" position="relative">
          {side ? (
            <TradeOpenForm side={side} requested={requested} {...formProps} />
          ) : (
            <MultiplyOpenForm
              key={loop.collateralAssetId}
              pair={loop}
              metrics={selected.data}
              risk={selected.risk}
              collateralReserve={selected.collateralReserve}
              debtReserve={selected.debtReserve}
              restrictToGroup
              {...formProps}
            />
          )}
        </Box>
      </ModalBody>
    </>
  )
}
