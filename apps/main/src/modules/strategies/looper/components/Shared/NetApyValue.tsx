import { type TextProps } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { BreakdownValue } from "@/modules/strategies/looper/components/Shared/BreakdownValue"
import {
  NetApyBreakdown,
  type NetApyBreakdownProps,
} from "@/modules/strategies/looper/components/Shared/NetApyBreakdown"
import { apyColor } from "@/modules/strategies/looper/utils/apy"

type NetApyValueProps = NetApyBreakdownProps & TextProps

export const NetApyValue: React.FC<NetApyValueProps> = ({
  leverage,
  collateral,
  debt,
  supplyApy,
  borrowApy,
  netApy,
  ...props
}) => {
  const { t } = useTranslation("common")
  return (
    <BreakdownValue
      color={apyColor(netApy)}
      breakdown={
        <NetApyBreakdown
          leverage={leverage}
          collateral={collateral}
          debt={debt}
          supplyApy={supplyApy}
          borrowApy={borrowApy}
          netApy={netApy}
        />
      }
      {...props}
    >
      {t("percent", { value: netApy * 100 })}
    </BreakdownValue>
  )
}
