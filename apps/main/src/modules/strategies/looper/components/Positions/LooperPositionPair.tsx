import {
  Card,
  CardHeader,
  CardTitle,
  Flex,
  Modal,
  ModalBody,
  ModalHeader,
  Separator,
  TextButton,
} from "@galacticcouncil/ui/components"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { AppSkeleton } from "@/modules/layout/components/LayoutSkeleton"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { PairDetails } from "@/modules/strategies/looper/components/PairDetails/PairDetails"
import { PairOverview } from "@/modules/strategies/looper/components/PairDetails/PairOverview"
import { type LooperPair } from "@/modules/strategies/looper/config/pairs"
import { useLooperPairsMetrics } from "@/modules/strategies/looper/hooks/useLooperPairMetrics"

type LooperPositionPairProps = {
  pair: LooperPair
}

export const LooperPositionPair: React.FC<LooperPositionPairProps> = ({
  pair,
}) => {
  const { t } = useTranslation("strategies")
  const display = useResolveAssetDisplay()
  const [row] = useLooperPairsMetrics([pair])
  const [isOpen, setIsOpen] = useState(false)

  if (!row?.data || !row.collateralReserve || !row.debtReserve) {
    return (
      <Card p="l">
        <AppSkeleton />
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("looper.positionPage.pairOverview")}</CardTitle>
      </CardHeader>
      <PairOverview
        row={row}
        data={row.data}
        collateralReserve={row.collateralReserve}
        debtReserve={row.debtReserve}
      />
      <Separator />
      <Flex justify="center" p="l">
        <TextButton variant="underline" onClick={() => setIsOpen(true)}>
          {t("looper.positionPage.pairDetails")}
        </TextButton>
      </Flex>
      <Modal variant="popup" open={isOpen} onOpenChange={setIsOpen}>
        <ModalHeader
          title={t("looper.pairDetails.title", {
            collateral: display(pair.collateralAssetId).symbol,
            debt: display(pair.debtAssetId).symbol,
          })}
        />
        <ModalBody>
          <PairDetails
            row={row}
            data={row.data}
            collateralReserve={row.collateralReserve}
            debtReserve={row.debtReserve}
          />
        </ModalBody>
      </Modal>
    </Card>
  )
}
