import { Text } from "@galacticcouncil/ui/components"

import { useFormatPnl } from "@/modules/strategies/looper/hooks/useFormatPnl"
import { pnlColor } from "@/modules/strategies/looper/utils/pnl"
import { type LooperPnl } from "@/modules/strategies/looper/utils/positions"

type LooperPnlValueProps = {
  pnl: LooperPnl
}

export const LooperPnlValue: React.FC<LooperPnlValueProps> = ({
  pnl: { usd, percent, isApprox },
}) => {
  const formatPnl = useFormatPnl()

  return (
    <>
      {formatPnl(usd, "usd", isApprox)}{" "}
      <Text as="span" color={pnlColor(percent)}>
        ({formatPnl(percent, "percent")})
      </Text>
    </>
  )
}
