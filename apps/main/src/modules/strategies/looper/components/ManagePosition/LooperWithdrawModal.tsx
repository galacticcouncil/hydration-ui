import { useState } from "react"
import { useTranslation } from "react-i18next"
import { formatUnits } from "viem"

import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { LooperAmountModal } from "@/modules/strategies/looper/components/ManagePosition/LooperAmountModal"
import { LooperWithdrawSummary } from "@/modules/strategies/looper/components/ManagePosition/LooperWithdrawSummary"
import { LooperPositionTitle } from "@/modules/strategies/looper/components/Shared/LooperPositionTitle"
import { WAD_DECIMALS } from "@/modules/strategies/looper/config/constants"
import { type LooperPair } from "@/modules/strategies/looper/config/pairs"
import {
  toTradeLimit,
  useExitQuote,
} from "@/modules/strategies/looper/hooks/useExitQuotes"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"
import {
  getCloseSale,
  getWithdrawSale,
  isClosingWithdraw,
} from "@/modules/strategies/looper/utils/projection"

type LooperWithdrawModalProps = {
  pair: LooperPair
  position: LooperPosition
  row: LooperPositionRow
  title: string
  collateralPriceUsd: number
  debtPriceUsd: number
  isPending: boolean
  onSubmit: (amount: string, isClose: boolean) => void
  onClose: () => void
}

const fromWad = (value: bigint) => Number(formatUnits(value, WAD_DECIMALS))

export const LooperWithdrawModal: React.FC<LooperWithdrawModalProps> = ({
  pair,
  position,
  row,
  title,
  collateralPriceUsd,
  debtPriceUsd,
  isPending,
  onSubmit,
  onClose,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const { collateral, debt } = row
  const [amount, setAmount] = useState("")

  const max = formatUnits(position.nav, collateral.decimals)
  const nav = Number(max)
  const leverage = fromWad(position.leverage)
  const tradeLimit = toTradeLimit(position)

  const withdrawn = Math.min(Number(amount || 0), nav)
  const isMax = withdrawn >= nav
  const [quotedAmount, isSettled] = useDebouncedValue(withdrawn)
  const sale = getWithdrawSale({
    amount: quotedAmount,
    nav,
    leverage,
    tradeLimit,
  })
  const { quote, isLoading } = useExitQuote(pair, isMax ? 0 : sale)

  const isUndecided = !isMax && (!isSettled || isLoading)
  // always from the partial withdraw's quote: the close's own could flip it back
  const isClose =
    withdrawn > 0 &&
    !isUndecided &&
    isClosingWithdraw({
      amount: withdrawn,
      nav,
      leverage,
      healthFactor: fromWad(position.healthFactor),
      targetLeverage: fromWad(position.targetLeverage),
      minHf: fromWad(pair.minHf),
      stepHf: fromWad(pair.stepHf),
      tradeLimit,
      minIntentAToken: Number(
        formatUnits(position.minIntentAToken, collateral.decimals),
      ),
      minIntentDebt: Number(formatUnits(position.minIntentDebt, debt.decimals)),
      collateralPriceInDebt:
        debtPriceUsd > 0 ? collateralPriceUsd / debtPriceUsd : 0,
      quote,
    })

  const closeNote = isMax
    ? t("looper.withdraw.maxNote", { debt: debt.symbol })
    : t("looper.withdraw.remainderNote", { debt: debt.symbol })

  return (
    <LooperAmountModal
      title={title}
      customTitle={
        <LooperPositionTitle
          row={row}
          title={t("looper.withdraw.title", {
            pair: `${collateral.symbol}/${debt.symbol}`,
          })}
        />
      }
      label={t("common:withdraw")}
      cta={isClose ? t("looper.withdraw.maxCta") : t("common:withdraw")}
      note={t("looper.withdraw.note", { symbol: collateral.symbol })}
      alert={isClose ? closeNote : undefined}
      summary={() => (
        <LooperWithdrawSummary
          pair={pair}
          position={position}
          withdrawn={isClose ? nav : withdrawn}
          sale={isClose ? getCloseSale({ nav, leverage }) : sale}
          isClose={isClose}
          collateralPriceUsd={collateralPriceUsd}
          debtPriceUsd={debtPriceUsd}
        />
      )}
      asset={collateral}
      max={max}
      maxLabel={t("looper.positions.netValue")}
      priceUsd={collateralPriceUsd}
      isPending={isPending}
      isBlocked={isUndecided}
      onAmountChange={setAmount}
      onSubmit={(submitted) => onSubmit(submitted, isClose)}
      onClose={onClose}
    />
  )
}
