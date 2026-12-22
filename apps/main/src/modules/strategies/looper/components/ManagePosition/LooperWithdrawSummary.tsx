import {
  ModalContentDivider,
  Summary,
  SummaryRow,
} from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"
import { formatUnits } from "viem"

import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { LooperSwapResult } from "@/modules/strategies/looper/components/Shared/LooperSwapResult"
import { WAD_DECIMALS } from "@/modules/strategies/looper/config/constants"
import { type LooperPair } from "@/modules/strategies/looper/config/pairs"
import {
  toTradeLimit,
  useExitQuote,
} from "@/modules/strategies/looper/hooks/useExitQuotes"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import {
  getCloseSplit,
  getExitCost,
  getWithdrawSale,
} from "@/modules/strategies/looper/utils/projection"

type LooperWithdrawSummaryProps = {
  pair: LooperPair
  position: LooperPosition
  // human units
  amount: string
  isMax: boolean
  collateralPriceUsd: number
  debtPriceUsd: number
}

export const LooperWithdrawSummary: React.FC<LooperWithdrawSummaryProps> = ({
  pair,
  position,
  amount,
  isMax,
  collateralPriceUsd,
  debtPriceUsd,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const display = useResolveAssetDisplay()
  const collateral = display(pair.collateralAssetId)
  const debt = display(pair.debtAssetId)
  const feeAsset = display(pair.feeAssetId)

  const nav = Number(formatUnits(position.nav, collateral.decimals))
  const leverage = Number(formatUnits(position.leverage, WAD_DECIMALS))
  const priceInDebt = debtPriceUsd > 0 ? collateralPriceUsd / debtPriceUsd : 0

  const withdrawn = isMax ? nav : Math.min(Number(amount || 0), nav)
  const [debouncedWithdrawn] = useDebouncedValue(withdrawn)
  const tradeLimit = toTradeLimit(position)
  // what the contract's unwind sells, beyond the debt, partial or close
  const sale = getWithdrawSale({
    amount: isMax ? nav : debouncedWithdrawn,
    nav,
    leverage,
    tradeLimit,
  })
  const { data: quote, isLoading } = useExitQuote(pair, sale)
  const exitCost = quote
    ? getExitCost({ sale, quote, collateralPriceInDebt: priceInDebt })
    : 0

  if (!(withdrawn > 0)) return null

  const cur = (value: number, symbol: string) =>
    t("common:currency", { value, symbol })
  const approx = (value: number, symbol: string) =>
    t("common:currency", {
      prefix: t("common:approx.short"),
      value,
      symbol,
    })

  // a partial withdraw pays the request; the position absorbs the cost, and
  // keeps what its sale bought beyond the debt as repaid debt, so the remaining
  // net value is nav − request − the exit cost of the whole sale. A close pays
  // out whatever equity is left after it, in both assets
  const split =
    isMax && quote
      ? getCloseSplit({
          nav,
          leverage,
          tradeLimit,
          quote,
          collateralPriceInDebt: priceInDebt,
        })
      : { collateral: withdrawn, debt: 0 }
  const hasLeftover = split.debt > 0
  const remainingNav = Math.max(0, nav - withdrawn - exitCost)
  const impact = -exitCost

  return (
    <>
      <ModalContentDivider />
      <Summary separator={<ModalContentDivider />}>
        <SummaryRow
          label={t("looper.withdraw.receive")}
          tooltip={
            hasLeftover
              ? t("looper.withdraw.leftoverTooltip", { debt: debt.symbol })
              : undefined
          }
          content={
            !isMax
              ? cur(split.collateral, collateral.symbol)
              : hasLeftover
                ? t("looper.withdraw.receiveBoth", {
                    collateral: approx(split.collateral, collateral.symbol),
                    debt: approx(split.debt, debt.symbol),
                  })
                : approx(split.collateral, collateral.symbol)
          }
          loading={isMax && isLoading}
        />
        {isMax && (
          <SummaryRow
            label={t("looper.withdraw.feeBudgetBack")}
            content={cur(
              Number(formatUnits(position.feeBudget, feeAsset.decimals)),
              feeAsset.symbol,
            )}
          />
        )}
        <SummaryRow
          label={
            impact > 0
              ? t("looper.withdraw.exitGain")
              : t("looper.withdraw.exitCost")
          }
          tooltip={t("looper.withdraw.exitTooltip", { debt: debt.symbol })}
          content={
            <LooperSwapResult
              value={impact}
              base={withdrawn}
              symbol={collateral.symbol}
            />
          }
          loading={isLoading}
        />
        {!isMax && (
          <SummaryRow
            label={t("looper.withdraw.remainingNetValue")}
            content={approx(remainingNav, collateral.symbol)}
            loading={isLoading}
          />
        )}
        {!isMax && (
          <SummaryRow
            label={t("looper.withdraw.remainingSize")}
            content={approx(remainingNav * leverage, collateral.symbol)}
            loading={isLoading}
          />
        )}
      </Summary>
    </>
  )
}
