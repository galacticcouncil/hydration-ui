import { Modal, ModalBody, ModalHeader } from "@galacticcouncil/ui/components"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import {
  MultiplyRewardsModalContent,
  type MultiplyRewardsModalContentProps,
} from "@/modules/strategies/multiply/components/MultiplyRewardsModalContent"

type MultiplyRewardsModalProps = MultiplyRewardsModalContentProps & {
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** The loops' rewards, laid out as the money market's rewards window. */
export const MultiplyRewardsModal: FC<MultiplyRewardsModalProps> = ({
  open,
  onOpenChange,
  ...content
}) => {
  const { t } = useTranslation(["strategies", "borrow"])

  return (
    <Modal open={open} onOpenChange={onOpenChange} variant="popup">
      <ModalHeader
        title={
          content.claimable.length
            ? t("borrow:rewards.title")
            : t("multiply.rewards.earning.modalTitle")
        }
      />
      <ModalBody scrollable={false}>
        {/* mounted while open only, so every opening starts at its default tab */}
        <MultiplyRewardsModalContent {...content} />
      </ModalBody>
    </Modal>
  )
}
