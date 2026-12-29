import {
  ModalContentDivider,
  Summary,
  SummaryRow,
} from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"
import { formatUnits } from "viem"

import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { LooperSwapResult } from "@/modules/strategies/looper/components/Shared/LooperSwapResult"
import { WAD_DECIMALS } from "@/modules/strategies/looper/config/constants"
import { type LooperPair } from "@/modules/strategies/looper/config/pairs"
import { useExitQuote } from "@/modules/strategies/looper/hooks/useExitQuotes"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { getShownSize } from "@/modules/strategies/looper/utils/positions"
import {
  getCloseValue,
  getExitCost,
  getExitCostShare,
  projectWithdraw,
  type WithdrawInput,
} from "@/modules/strategies/looper/utils/projection"
import { getTradeSide } from "@/modules/strategies/looper/utils/trade"

type LooperWithdrawSummaryProps = {
  pair: LooperPair
  position: LooperPosition
  // collateral: what to get a quote for
  sale: number
  // null for a close
  partial: WithdrawInput | null
  collateralPriceUsd: number
  debtPriceUsd: number
}

export const LooperWithdrawSummary: React.FC<LooperWithdrawSummaryProps> = ({
  pair,
  position,
  sale,
  partial,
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

  const isClose = partial === null
  const withdrawn = partial?.amount ?? nav

  const { quote, isLoading } = useExitQuote(pair, sale)
  const after =
    partial &&
    projectWithdraw(partial, getExitCostShare(quote, priceInDebt) ?? 0)
  const exitCost = getExitCost({
    sale: after?.sale ?? sale,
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
  const received = isClose ? (closeValue ?? nav) : withdrawn
  const newSize =
    after &&
    getShownSize(pair, {
      nav: after.nav,
      leverage: after.leverage,
      collateral,
      debt,
      collateralPriceUsd,
      debtPriceUsd,
    })
  const isExitCostMissing = exitCost === null && !isLoading

  return (
    <>
      <ModalContentDivider />
      <Summary separator={<ModalContentDivider />}>
        <SummaryRow
          label={t("looper.withdraw.receive")}
          tooltip={
            isClose
              ? t("looper.withdraw.leftoverTooltip", {
                  collateral: collateral.symbol,
                  debt: debt.symbol,
                })
              : undefined
          }
          content={
            isClose
              ? approx(received, collateral.symbol)
              : cur(received, collateral.symbol)
          }
          loading={isClose && isLoading}
        />
        {isClose && (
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
                value={0 - exitCost}
                base={withdrawn}
                symbol={collateral.symbol}
              />
            )
          }
          loading={isLoading}
        />
        {after && (
          <SummaryRow
            label={t("looper.withdraw.newNetValue")}
            content={approx(after.nav, collateral.symbol)}
            loading={isLoading}
          />
        )}
        {newSize && (
          <SummaryRow
            label={
              getTradeSide(pair)
                ? t("looper.withdraw.newSize")
                : t("looper.withdraw.newTotalCollateral")
            }
            content={approx(newSize.amount ?? 0, newSize.symbol)}
            loading={isLoading || newSize.amount === null}
          />
        )}
      </Summary>
    </>
  )
}
