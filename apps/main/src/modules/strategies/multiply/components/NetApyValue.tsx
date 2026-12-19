import { Text, type TextProps, Tooltip } from "@galacticcouncil/ui/components"
import { getToken, pxToRem } from "@galacticcouncil/ui/utils"
import { useTranslation } from "react-i18next"

import {
  NetApyBreakdown,
  type NetApyBreakdownProps,
} from "@/modules/strategies/multiply/components/NetApyBreakdown"
import { apyColor } from "@/modules/strategies/multiply/utils/apy"

type NetApyValueProps = NetApyBreakdownProps & TextProps

/** The net APY, underlined, with its breakdown at `leverage` on hover. */
export const NetApyValue: React.FC<NetApyValueProps> = ({
  leverage,
  collateral,
  debt,
  supplyApy,
  borrowApy,
  netApy,
  ...props
}) => {
  const { t } = useTranslation(["strategies", "common"])
  return (
    <Tooltip
      side="left"
      maxWidth={pxToRem(288)}
      text={
        <NetApyBreakdown
          leverage={leverage}
          collateral={collateral}
          debt={debt}
          supplyApy={supplyApy}
          borrowApy={borrowApy}
          netApy={netApy}
        />
      }
      asChild
    >
      <Text
        as="span"
        color={apyColor(netApy)}
        decoration={(theme) =>
          `underline dotted color-mix(in srgb, ${getToken("text.low")(theme)} 75%, transparent) 1px`
        }
        sx={{ textUnderlineOffset: pxToRem(3), cursor: "help" }}
        {...props}
      >
        {t("common:percent", { value: netApy * 100 })}
      </Text>
    </Tooltip>
  )
}
