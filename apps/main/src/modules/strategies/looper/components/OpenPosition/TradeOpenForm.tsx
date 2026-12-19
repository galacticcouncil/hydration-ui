import { LooperOpenForm } from "@/modules/strategies/looper/components/OpenPosition/LooperOpenForm"
import { type TradeSide } from "@/modules/strategies/looper/config/pairs"
import { useTradeSelection } from "@/modules/strategies/looper/hooks/useTradeSelection"
import { getTradeAssets } from "@/modules/strategies/looper/utils/trade"

type TradeOpenFormProps = Pick<
  React.ComponentProps<typeof LooperOpenForm>,
  | "onPairChange"
  | "onSuccess"
  | "swapStep"
  | "onSwapStepChange"
  | "onSwapPendingChange"
> & {
  side: TradeSide
  requested: { collateral?: string; debt?: string }
}

export const TradeOpenForm: React.FC<TradeOpenFormProps> = ({
  side,
  requested,
  ...props
}) => {
  const { pair, row } = useTradeSelection(side, requested)

  return (
    <LooperOpenForm
      key={`${side}-${getTradeAssets(side, pair).assetId}`}
      side={side}
      pair={pair}
      metrics={row?.data}
      risk={row?.risk ?? null}
      collateralReserve={row?.collateralReserve}
      debtReserve={row?.debtReserve}
      {...props}
    />
  )
}
