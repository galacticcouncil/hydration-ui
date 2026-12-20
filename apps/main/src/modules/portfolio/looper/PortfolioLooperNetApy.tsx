import { Text } from "@galacticcouncil/ui/components"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { NetApyValue } from "@/modules/strategies/looper/components/Shared/NetApyValue"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type PortfolioLooperNetApyProps = {
  readonly row: LooperPositionRow
}

export const PortfolioLooperNetApy: FC<PortfolioLooperNetApyProps> = ({
  row: { netApy, supplyApy, borrowApy, leverage, collateral, debt },
}) => {
  const { t } = useTranslation("common")

  if (netApy === null || supplyApy === null || borrowApy === null) {
    return (
      <Text fs="p4" fw={500} lh={1}>
        {t("notAvailable")}
      </Text>
    )
  }

  return (
    <NetApyValue
      fs="p4"
      fw={500}
      leverage={leverage}
      collateral={collateral}
      debt={debt}
      supplyApy={supplyApy}
      borrowApy={borrowApy}
      netApy={netApy}
    />
  )
}
