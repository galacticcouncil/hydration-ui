import { ModalHeader } from "@galacticcouncil/ui/components"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { PerpsPosition } from "@/modules/perps/PerpsPage.data"
import { getMarketPair } from "@/modules/perps/utils/pair"

type Props = {
  title: string
  position: PerpsPosition
}

/** "BTC / USDC · Long · 0.05 BTC · Isolated 14×" under the title, shared by the position modals. */
export const PerpsPositionModalHeader: FC<Props> = ({ title, position }) => {
  const { t } = useTranslation("perps")
  const { base, quote } = getMarketPair(position.coin)

  return (
    <ModalHeader
      title={title}
      description={t("close.description", {
        pair: t("pair", { base, quote }),
        side: t(position.isLong ? "ticket.long" : "ticket.short"),
        size: position.size,
        coin: base,
        mode: t(
          position.isIsolated ? "marginMode.isolated" : "marginMode.cross",
        ),
        leverage: position.leverage,
      })}
      align="center"
    />
  )
}
