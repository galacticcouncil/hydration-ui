import { useTranslation } from "react-i18next"
import { formatUnits } from "viem"

import { LooperAmountModal } from "@/modules/strategies/looper/components/ManagePosition/LooperAmountModal"
import { LooperCloseModal } from "@/modules/strategies/looper/components/ManagePosition/LooperCloseModal"
import { LooperPositionDepositModal } from "@/modules/strategies/looper/components/ManagePosition/LooperPositionDepositModal"
import { LooperWithdrawSummary } from "@/modules/strategies/looper/components/ManagePosition/LooperWithdrawSummary"
import { LooperPnlHistoryModal } from "@/modules/strategies/looper/components/Positions/LooperPnlHistoryModal"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { type LooperPositionWrites } from "@/modules/strategies/looper/hooks/useLooperPositionWrites"
import { type PnlUnit } from "@/modules/strategies/looper/utils/pnl"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

export type LooperPositionAction =
  | "deposit"
  | "withdraw"
  | "close"
  | "pnlHistory"

type LooperPositionModalsProps = {
  action: LooperPositionAction
  positionAtOpen: LooperPosition
  row: LooperPositionRow
  writes: LooperPositionWrites
  pnlUnit?: PnlUnit
  onClose: () => void
}

export const LooperPositionModals: React.FC<LooperPositionModalsProps> = ({
  action,
  positionAtOpen,
  row,
  writes,
  pnlUnit = "usd",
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
          title={t("looper.deposit.title", { pair: pairLabel })}
          collateralPriceUsd={collateralPriceUsd}
          debtPriceUsd={debtPriceUsd}
          isPending={writes.deposit.isPending}
          onSubmit={(input) => {
            writes.deposit.mutate({ position: positionAtOpen, ...input })
            onClose()
          }}
          onClose={onClose}
        />
      )
    case "withdraw":
      return (
        <LooperAmountModal
          title={t("looper.withdraw.title", { pair: pairLabel })}
          cta={t("common:withdraw")}
          maxCta={t("looper.withdraw.maxCta")}
          note={t("looper.withdraw.note", { symbol: collateral.symbol })}
          maxNote={t("looper.withdraw.maxNote", { debt: debt.symbol })}
          summary={(value, isMax) => (
            <LooperWithdrawSummary
              pair={pair}
              position={positionAtOpen}
              amount={value}
              isMax={isMax}
              collateralPriceUsd={collateralPriceUsd}
              debtPriceUsd={debtPriceUsd}
            />
          )}
          asset={collateral}
          max={formatUnits(positionAtOpen.nav, collateral.decimals)}
          maxLabel={t("looper.positions.netValue")}
          priceUsd={collateralPriceUsd}
          isPending={writes.withdraw.isPending || writes.close.isPending}
          onSubmit={(amount, isMax) => {
            // max is the net value as last read; once interest accrues, a withdraw of it
            // could leave dust
            if (isMax) writes.close.mutate(positionAtOpen)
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
          directionalPnl={row.kind === "directional" ? row.pnl : undefined}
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
    case "pnlHistory":
      return (
        <LooperPnlHistoryModal
          title={pairLabel}
          pair={pair}
          position={row.position}
          collateral={collateral}
          debt={debt}
          collateralPriceUsd={collateralPriceUsd}
          unit={pnlUnit}
          onClose={onClose}
        />
      )
  }
}
