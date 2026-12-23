import { Modal, ModalBody, ModalHeader } from "@galacticcouncil/ui/components"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import {
  LooperRewardsModalContent,
  type LooperRewardsModalContentProps,
} from "@/modules/strategies/looper/components/Rewards/LooperRewardsModalContent"

type LooperRewardsModalProps = LooperRewardsModalContentProps & {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export const LooperRewardsModal: FC<LooperRewardsModalProps> = ({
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
            : t("looper.rewards.earning.modalTitle")
        }
      />
      <ModalBody scrollable={false}>
        <LooperRewardsModalContent {...content} />
      </ModalBody>
    </Modal>
  )
}
