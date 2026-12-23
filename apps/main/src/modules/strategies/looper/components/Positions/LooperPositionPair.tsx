import {
  Card,
  CardHeader,
  CardTitle,
  Flex,
  Separator,
  TextButton,
} from "@galacticcouncil/ui/components"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { AppSkeleton } from "@/modules/layout/components/LayoutSkeleton"
import { LooperPairDetailsModal } from "@/modules/strategies/looper/components/PairDetails/LooperPairDetailsModal"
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
      <LooperPairDetailsModal
        row={isOpen ? row : null}
        onClose={() => setIsOpen(false)}
      />
    </Card>
  )
}
