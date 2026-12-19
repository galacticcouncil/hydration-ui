import { MultiplyOpenForm } from "@/modules/strategies/multiply/components/MultiplyOpenForm"
import { type TradeSide } from "@/modules/strategies/multiply/config/pairs"
import { useTradeSelection } from "@/modules/strategies/multiply/hooks/useTradeSelection"
import { getTradeAssets } from "@/modules/strategies/multiply/utils/trade"

type TradeOpenFormProps = Pick<
  React.ComponentProps<typeof MultiplyOpenForm>,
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
    <MultiplyOpenForm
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
