import { type ReserveSummary } from "@galacticcouncil/money-market/types"
import { Flex, Grid, Separator, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useTranslation } from "react-i18next"

import { useResolveReserveApy } from "@/modules/money-market/apy/ReserveApyProvider"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { PairRateCard } from "@/modules/strategies/looper/components/PairDetails/PairRateCard"
import { PairRiskIndicator } from "@/modules/strategies/looper/components/Shared/PairRiskIndicator"
import {
  type LooperPairMetrics,
  type LooperPairRow,
} from "@/modules/strategies/looper/hooks/useLooperPairMetrics"
import { getTradeSide } from "@/modules/strategies/looper/utils/trade"

export type PairOverviewProps = {
  row: LooperPairRow
  data: LooperPairMetrics
  collateralReserve: ReserveSummary
  debtReserve: ReserveSummary
}

export const PairOverview: React.FC<PairOverviewProps> = ({
  row,
  data,
  collateralReserve,
  debtReserve,
}) => {
  const { t } = useTranslation("strategies")
  const display = useResolveAssetDisplay()
  const resolveApy = useResolveReserveApy()
  const { pair, risk } = row
  const collateral = display(pair.collateralAssetId).symbol
  const debt = display(pair.debtAssetId).symbol

  return (
    <>
      <Grid columnTemplate="minmax(0, 1fr) auto minmax(0, 1fr)">
        <PairRateCard
          assetId={pair.collateralAssetId}
          rate={row.supplyRate ?? resolveApy(collateralReserve).supply}
          side="supply"
          fallback={data.supplyApy}
        />
        <Separator orientation="vertical" />
        <PairRateCard
          assetId={pair.debtAssetId}
          rate={resolveApy(debtReserve).borrow}
          side="borrow"
          fallback={data.borrowApy}
        />
      </Grid>
      <Separator />
      <Flex align="center" justify="space-between" gap="m" p="l">
        <Text fs="p5" color={getToken("text.medium")}>
          {t("looper.pairDetails.riskLevel")}
        </Text>
        <PairRiskIndicator
          risk={risk ?? null}
          collateral={collateral}
          debt={debt}
          hf={data.maxLeverageHf}
          isShort={getTradeSide(pair) === "short"}
          withLabel
        />
      </Flex>
    </>
  )
}
