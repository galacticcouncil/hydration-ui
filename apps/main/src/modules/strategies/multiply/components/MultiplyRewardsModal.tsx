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
        <MultiplyRewardsModalContent {...content} />
      </ModalBody>
    </Modal>
  )
}
