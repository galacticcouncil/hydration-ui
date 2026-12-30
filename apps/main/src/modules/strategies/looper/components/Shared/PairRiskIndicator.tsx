import {
  Box,
  RiskIndicator,
  type RiskIndicatorSize,
  Skeleton,
  Tooltip,
} from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { type TradeSide } from "@/modules/strategies/looper/config/pairs"
import { type PairRisk } from "@/modules/strategies/looper/hooks/usePairRiskLevels"
import {
  fallToRise,
  getLiquidationBuffer,
} from "@/modules/strategies/looper/utils/risk"

type PairRiskIndicatorProps = {
  withLabel?: boolean
  size?: RiskIndicatorSize
  group?: TradeSide
  /** a short is liquidated by a rise of the debt asset, not a fall of the collateral */
  isShort?: boolean
} & (
  | {
      risk: PairRisk
      collateral: string
      debt: string
      hf: number
      leverage?: number
    }
  | {
      risk: null
      collateral?: string
      debt?: string
      hf?: number
      leverage?: number
    }
)

export const PairRiskIndicator: React.FC<PairRiskIndicatorProps> = ({
  withLabel,
  size,
  group,
  isShort,
  ...props
}) => {
  const { t } = useTranslation(["looper", "strategies"])

  if (props.risk === null)
    return (
      <Box as="span" display="inline-flex" position="relative">
        <RiskIndicator
          level="medium"
          withLabel={withLabel}
          size={size}
          sx={{ visibility: "hidden" }}
          aria-hidden
        />
        <Skeleton
          borderRadius={9999}
          style={{ position: "absolute", inset: 0 }}
        />
      </Box>
    )

  const { risk, collateral, debt, hf, leverage } = props

  const buffer = getLiquidationBuffer(hf)

  const why = group
    ? risk.largestFall === null
      ? t("risk.noHistory")
      : t(`risk.${group}`, {
          pair:
            group === "short"
              ? `${debt}/${collateral}`
              : `${collateral}/${debt}`,
          move:
            group === "short"
              ? fallToRise(risk.largestFall) * 100
              : risk.largestFall * 100,
          buffer: group === "short" ? fallToRise(buffer) * 100 : buffer * 100,
        })
    : risk.correlated
      ? t("risk.correlated")
      : risk.largestFall === null
        ? t("risk.noHistory")
        : isShort
          ? t(leverage ? "risk.riseAt" : "risk.rise", {
              leverage:
                leverage &&
                t("strategies:cards.looper.leverage", { value: leverage }),
              collateral,
              debt,
              rise: fallToRise(risk.largestFall) * 100,
              buffer: fallToRise(buffer) * 100,
            })
          : t(leverage ? "risk.fallAt" : "risk.fall", {
              leverage:
                leverage &&
                t("strategies:cards.looper.leverage", { value: leverage }),
              collateral,
              debt,
              fall: risk.largestFall * 100,
              buffer: buffer * 100,
            })

  return (
    <Tooltip text={why} side="left" asChild>
      <RiskIndicator level={risk.level} withLabel={withLabel} size={size} />
    </Tooltip>
  )
}
