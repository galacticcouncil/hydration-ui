import { useTranslation } from "react-i18next"

import { LooperCloseModal } from "@/modules/strategies/looper/components/ManagePosition/LooperCloseModal"
import { LooperPositionDepositModal } from "@/modules/strategies/looper/components/ManagePosition/LooperPositionDepositModal"
import { LooperTradeLimitModal } from "@/modules/strategies/looper/components/ManagePosition/LooperTradeLimitModal"
import { LooperWithdrawModal } from "@/modules/strategies/looper/components/ManagePosition/LooperWithdrawModal"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { type LooperPositionWrites } from "@/modules/strategies/looper/hooks/useLooperPositionWrites"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

export type LooperPositionAction =
  | "deposit"
  | "withdraw"
  | "close"
  | "tradeLimit"

type LooperPositionModalsProps = {
  action: LooperPositionAction
  positionAtOpen: LooperPosition
  row: LooperPositionRow
  writes: LooperPositionWrites
  onClose: () => void
}

export const LooperPositionModals: React.FC<LooperPositionModalsProps> = ({
  action,
  positionAtOpen,
  row,
  writes,
  onClose,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const { pair, side, collateral, debt, collateralPriceUsd, debtPriceUsd } = row
  const symbols = `${collateral.symbol}/${debt.symbol}`
  const pairLabel = side ? `${t(`looper.group.${side}`)} · ${symbols}` : symbols

  switch (action) {
    case "deposit":
      return (
        <LooperPositionDepositModal
          pair={pair}
          position={positionAtOpen}
          row={row}
          title={t("looper.deposit.title", { pair: pairLabel })}
          collateralPriceUsd={collateralPriceUsd}
          debtPriceUsd={debtPriceUsd}
          isPending={writes.deposit.isPending}
          onSubmit={(input) =>
            writes.deposit.mutateAsync({ position: positionAtOpen, ...input })
          }
          onClose={onClose}
        />
      )
    case "withdraw":
      return (
        <LooperWithdrawModal
          pair={pair}
          position={positionAtOpen}
          row={row}
          title={t("looper.withdraw.title", { pair: pairLabel })}
          collateralPriceUsd={collateralPriceUsd}
          debtPriceUsd={debtPriceUsd}
          isPending={writes.withdraw.isPending || writes.close.isPending}
          onSubmit={(amount, isClose) => {
            if (isClose) writes.close.mutate(positionAtOpen)
            else writes.withdraw.mutate({ position: positionAtOpen, amount })
            onClose()
          }}
          onClose={onClose}
        />
      )
    case "close":
      return (
        <LooperCloseModal
          pair={pair}
          position={positionAtOpen}
          row={row}
          collateralPriceUsd={collateralPriceUsd}
          debtPriceUsd={debtPriceUsd}
          isPending={writes.close.isPending}
          onSubmit={() => {
            writes.close.mutate(positionAtOpen)
            onClose()
          }}
          onClose={onClose}
        />
      )
    case "tradeLimit":
      return (
        <LooperTradeLimitModal
          position={positionAtOpen}
          isPending={writes.setTradeLimit.isPending}
          onSubmit={(slippage) => {
            writes.setTradeLimit.mutate({ position: positionAtOpen, slippage })
            onClose()
          }}
          onClose={onClose}
        />
      )
  }
}
