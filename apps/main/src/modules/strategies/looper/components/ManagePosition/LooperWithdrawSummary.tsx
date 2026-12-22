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
  getCloseSale,
  getCloseValue,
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
  const sale = isMax
    ? getCloseSale({ nav, leverage })
    : getWithdrawSale({
        amount: debouncedWithdrawn,
        nav,
        leverage,
        tradeLimit: toTradeLimit(position),
      })
  const {
    data: quote,
    isLoading: isQuoteLoading,
    isFetched,
  } = useExitQuote(pair, sale)
  // TanStack reports isLoading again on every refetch while the query has no data
  const isLoading = isQuoteLoading && !isFetched
  const exitCost = getExitCost({
    sale,
    quote,
    collateralPriceInDebt: priceInDebt,
  })

  if (!(withdrawn > 0)) return null

  const cur = (value: number, symbol: string) =>
    t("common:currency", { value, symbol })
  const approx = (value: number, symbol: string) =>
    t("common:currency", {
      prefix: t("common:approx.short"),
      value,
      symbol,
    })

  // A partial withdraw pays the request: the position absorbs the exit cost and keeps
  // the sale's surplus as repaid debt. A close pays out all that is left.
  const closeValue = getCloseValue({
    nav,
    leverage,
    quote,
    collateralPriceInDebt: priceInDebt,
  })
  const received = isMax ? (closeValue ?? nav) : withdrawn
  const remainingNav = Math.max(0, nav - withdrawn - (exitCost ?? 0))
  const isExitCostMissing = exitCost === null && !isLoading

  return (
    <>
      <ModalContentDivider />
      <Summary separator={<ModalContentDivider />}>
        <SummaryRow
          label={t("looper.withdraw.receive")}
          tooltip={
            isMax
              ? t("looper.withdraw.leftoverTooltip", {
                  collateral: collateral.symbol,
                  debt: debt.symbol,
                })
              : undefined
          }
          content={
            isMax
              ? approx(received, collateral.symbol)
              : cur(received, collateral.symbol)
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
            exitCost !== null && exitCost < 0
              ? t("looper.withdraw.exitGain")
              : t("looper.withdraw.exitCost")
          }
          tooltip={
            isExitCostMissing
              ? t("looper.withdraw.exitMissingTooltip")
              : t("looper.withdraw.exitTooltip", { debt: debt.symbol })
          }
          content={
            exitCost === null ? (
              t("common:notAvailable")
            ) : (
              <LooperSwapResult
                value={-exitCost}
                base={withdrawn}
                symbol={collateral.symbol}
              />
            )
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
