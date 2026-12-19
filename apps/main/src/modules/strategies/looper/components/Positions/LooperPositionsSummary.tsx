import { ValueStats } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"
import { formatUnits } from "viem"

import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { SSummary } from "@/modules/strategies/looper/components/Positions/LooperPositionsSummary.styled"
import { LooperRewardsClaim } from "@/modules/strategies/looper/components/Rewards/LooperRewardsClaim"
import { WAD_DECIMALS } from "@/modules/strategies/looper/config/constants"
import { useLooperPairsMetrics } from "@/modules/strategies/looper/hooks/useLooperPairMetrics"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { getShownLeverage } from "@/modules/strategies/looper/utils/trade"

type LooperPositionsSummaryProps = {
  positions: LooperPosition[]
  pairs: ReturnType<typeof useLooperPairsMetrics>
}

export const LooperPositionsSummary: React.FC<LooperPositionsSummaryProps> = ({
  positions,
  pairs,
}) => {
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
            label={t("looper.positions.netValue")}
            value={t("common:currency", { value: netValue })}
          />
        </div>
        <div>
          <ValueStats
            wrap
            size="small"
            label={t("looper.positions.exposure")}
            value={t("common:currency", { value: exposure })}
          />
        </div>
        <LooperRewardsClaim variant="stat" />
      </div>
    </SSummary>
  )
}
