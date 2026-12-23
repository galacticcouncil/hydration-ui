import {
  Box,
  Modal,
  ModalBody,
  ModalHeader,
} from "@galacticcouncil/ui/components"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { LooperOpenForm } from "@/modules/strategies/looper/components/OpenPosition/LooperOpenForm"
import { TradeOpenForm } from "@/modules/strategies/looper/components/OpenPosition/TradeOpenForm"
import { LoopGroupTitle } from "@/modules/strategies/looper/components/Shared/LoopGroupTitle"
import { type LooperPair } from "@/modules/strategies/looper/config/pairs"
import { useLoopSelection } from "@/modules/strategies/looper/hooks/useLoopSelection"
import {
  getTradeSide,
  resolveTradePair,
} from "@/modules/strategies/looper/utils/trade"

type LooperDepositModalProps = {
  pair: LooperPair | null
  onClose: () => void
}

export const LooperDepositModal: React.FC<LooperDepositModalProps> = ({
  pair,
  onClose,
}) => (
  <Modal variant="popup" open={!!pair} onOpenChange={onClose}>
    {pair && <LooperDepositContent initial={pair} onClose={onClose} />}
  </Modal>
)

type LooperDepositContentProps = {
  initial: LooperPair
  onClose: () => void
}

const LooperDepositContent: React.FC<LooperDepositContentProps> = ({
  initial,
  onClose,
}) => {
  const { t } = useTranslation("strategies")
  const display = useResolveAssetDisplay()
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
    ? t("looper.open.groupModalTitle", {
        group: t(`looper.group.${side}`),
      })
    : t("looper.open.modalTitle", {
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
          title={t("looper.swap.title", {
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
            <LooperOpenForm
              key={loop.collateralAssetId}
              pair={loop}
              metrics={selected.data}
              riskAt={selected.riskAt}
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
