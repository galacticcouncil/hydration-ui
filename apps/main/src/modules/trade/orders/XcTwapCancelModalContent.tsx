import { Button, ModalBody, ModalHeader } from "@galacticcouncil/ui/components"
import { shortenAccountAddress } from "@galacticcouncil/utils"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { XcTwapOrderInfo } from "@/modules/trade/orders/lib/orderData"

type XcTwapCancelModalContentProps = {
  readonly xc: XcTwapOrderInfo
  /** Runs in the parent: this content unmounts on close, which drops `mutate` callbacks */
  readonly onConfirm: () => void
  readonly onClose: () => void
}

export const XcTwapCancelModalContent: FC<XcTwapCancelModalContentProps> = ({
  xc,
  onConfirm,
  onClose,
}) => {
  const { t } = useTranslation("trade")

  return (
    <>
      <ModalHeader
        align="center"
        title={t("trade.orders.xc.cancel.title")}
        description={t("trade.orders.xc.cancel.description", {
          symbol: xc.destination?.symbol ?? xc.terms.destinationAsset,
          recipient: shortenAccountAddress(xc.terms.recipient),
          refundTo: shortenAccountAddress(xc.terms.refundTo),
        })}
      />
      <ModalBody display="flex" sx={{ justifyContent: "space-between" }}>
        <Button variant="secondary" onClick={onClose}>
          {t("trade.cancelOrder.close")}
        </Button>
        <Button
          variant="primary"
          onClick={() => {
            onConfirm()
            onClose()
          }}
        >
          {t("trade.orders.xc.cancel.cta")}
        </Button>
      </ModalBody>
    </>
  )
}
