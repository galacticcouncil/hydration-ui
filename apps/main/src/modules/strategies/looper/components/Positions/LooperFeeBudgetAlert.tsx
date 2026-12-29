import { useTranslation } from "react-i18next"
import { formatUnits } from "viem"

import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { LooperTopUpAlert } from "@/modules/strategies/looper/components/Positions/LooperTopUpAlert"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"

type LooperFeeBudgetAlertProps = {
  position: LooperPosition
}

export const LooperFeeBudgetAlert: React.FC<LooperFeeBudgetAlertProps> = ({
  position: { address, pair, feeBudget },
}) => {
  const { t } = useTranslation("looper")
  const asset = useResolveAssetDisplay()(pair.feeAssetId)
  const { symbol } = asset
  const amount = Number(formatUnits(pair.feeBudget - feeBudget, asset.decimals))
  if (amount <= 0) return null

  return (
    <LooperTopUpAlert
      title={t("feeBudgetStall.title", { symbol })}
      asset={asset}
      steps={t("feeBudgetStall.steps", { amount, symbol })}
      address={address}
      notes={[t("feeBudgetStall.leftover")]}
    />
  )
}
