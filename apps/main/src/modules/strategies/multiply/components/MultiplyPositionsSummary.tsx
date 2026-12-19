import { ValueStats } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"
import { formatUnits } from "viem"

import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { SSummary } from "@/modules/strategies/multiply/components/MultiplyPositionsSummary.styled"
import { MultiplyRewardsClaim } from "@/modules/strategies/multiply/components/MultiplyRewardsClaim"
import { WAD_DECIMALS } from "@/modules/strategies/multiply/config/constants"
import { useMultiplyPairsMetrics } from "@/modules/strategies/multiply/hooks/useMultiplyPairMetrics"
import { type MultiplyPosition } from "@/modules/strategies/multiply/hooks/useMultiplyPositions"
import { getShownLeverage } from "@/modules/strategies/multiply/utils/trade"

type MultiplyPositionsSummaryProps = {
  positions: MultiplyPosition[]
  pairs: ReturnType<typeof useMultiplyPairsMetrics>
}

export const MultiplyPositionsSummary: React.FC<
  MultiplyPositionsSummaryProps
> = ({ positions, pairs }) => {
  const { t } = useTranslation(["strategies", "common"])
  const display = useResolveAssetDisplay()

  const prices = new Map(
    pairs.map(({ pair, collateralReserve }) => [
      pair.slug,
      Number(collateralReserve?.priceInUsd ?? 0),
    ]),
  )

  let netValue = 0
  let exposure = 0

  for (const position of positions) {
    const price = prices.get(position.pair.slug) ?? 0
    const { decimals } = display(position.pair.collateralAssetId)
    const usd = (value: bigint) => Number(formatUnits(value, decimals)) * price
    const nav = usd(position.nav)
    const leverage = Number(formatUnits(position.leverage, WAD_DECIMALS))

    netValue += nav
    exposure += nav * getShownLeverage(position.pair, leverage)
  }

  return (
    <SSummary>
      <div>
        <div>
          <ValueStats
            wrap
            size="small"
            label={t("multiply.positions.netValue")}
            value={t("common:currency", { value: netValue })}
          />
        </div>
        <div>
          <ValueStats
            wrap
            size="small"
            label={t("multiply.positions.exposure")}
            value={t("common:currency", { value: exposure })}
          />
        </div>
        {/* the rewards of every position, open or closed, claimed here */}
        <MultiplyRewardsClaim variant="stat" />
      </div>
    </SSummary>
  )
}
