import { Swap } from "@galacticcouncil/sdk-next/sor"
import { Routes } from "@galacticcouncil/ui/assets/icons"
import { Button, Flex, Icon, Modal } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { TradeType } from "@/api/trade"
import { mapRoutes } from "@/modules/trade/swap/components/TradeRoutes/TradeRoutes.utils"
import { TradeRoutesModalContent } from "@/modules/trade/swap/components/TradeRoutes/TradeRoutesModalContent"
import { TAsset, useAssets } from "@/providers/assetsProvider"

type TradeRoutesProps = {
  readonly swapType: TradeType
  readonly totalFeesDisplay: string
  readonly routes: ReadonlyArray<Swap>
  /** shown instead of the registry's, e.g. a pool share by its money-market name */
  readonly assets?: ReadonlyArray<TAsset>
}

export const TradeRoutes = ({
  swapType,
  totalFeesDisplay,
  routes,
  assets,
}: TradeRoutesProps) => {
  const { t } = useTranslation(["trade", "common"])
  const { getAssetWithFallback } = useAssets()

  const [isModalOpen, setIsModalOpen] = useState(false)

  const mappedRoutes = mapRoutes(
    swapType,
    routes,
    (id) =>
      assets?.find((asset) => asset.id === String(id)) ??
      getAssetWithFallback(id),
  )

  return (
    <>
      <Flex align="center" gap="s">
        <Flex gap="xs" align="center">
          {t("market.summary.routes.count", { count: mappedRoutes.length })}
          <Icon
            height={24}
            width={14}
            component={Routes}
            color={getToken("buttons.primary.high.rest")}
          />
        </Flex>
        <Button
          size="micro"
          uppercase
          variant="muted"
          outline
          onClick={() => setIsModalOpen(true)}
        >
          {t("common:preview")}
        </Button>
      </Flex>
      <Modal open={isModalOpen} onOpenChange={setIsModalOpen}>
        <TradeRoutesModalContent
          totalFeesDisplay={totalFeesDisplay}
          routes={mappedRoutes}
        />
      </Modal>
    </>
  )
}
