import {
  ModalContentDivider,
  Summary,
  SummaryRow,
} from "@galacticcouncil/ui/components"
import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { formatUnits } from "viem"

import { bestSellQuery } from "@/api/trade"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { LooperTradeLimitRow } from "@/modules/strategies/looper/components/ManagePosition/LooperTradeLimitRow"
import { LooperSwapResult } from "@/modules/strategies/looper/components/Shared/LooperSwapResult"
import { WAD_DECIMALS } from "@/modules/strategies/looper/config/constants"
import { type LooperPair } from "@/modules/strategies/looper/config/pairs"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { getShownSize } from "@/modules/strategies/looper/utils/positions"
import { getEntryCost } from "@/modules/strategies/looper/utils/projection"
import { useRpcProvider } from "@/providers/rpcProvider"
import { toLooperBps } from "@/states/looperSettings"

type LooperDepositSummaryProps = {
  pair: LooperPair
  position: LooperPosition
  // human units
  amount: string
  collateralPriceUsd: number
  debtPriceUsd: number
  // percent
  slippage: number
}

export const LooperDepositSummary: React.FC<LooperDepositSummaryProps> = ({
  pair,
  position,
  amount,
  collateralPriceUsd,
  debtPriceUsd,
  slippage,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const rpc = useRpcProvider()
  const display = useResolveAssetDisplay()
  const collateral = display(pair.collateralAssetId)
  const debt = display(pair.debtAssetId)

  const nav = Number(formatUnits(position.nav, collateral.decimals))
  const leverage = Number(formatUnits(position.targetLeverage, WAD_DECIMALS))
  const priceInDebt = debtPriceUsd > 0 ? collateralPriceUsd / debtPriceUsd : 0
  const deposited = Number(amount || 0)
  const borrowed = deposited * (leverage - 1) * priceInDebt

  const [debouncedBorrowed] = useDebouncedValue(
    borrowed > 0 ? borrowed.toFixed(debt.decimals) : "",
  )
  const { data: quote, isLoading } = useQuery(
    bestSellQuery(rpc, {
      assetIn: pair.debtAssetId,
      assetOut: pair.collateralAssetId,
      amountIn: debouncedBorrowed,
    }),
  )
  const entryCost = quote
    ? getEntryCost({
        amount: deposited,
        debt: Number(debouncedBorrowed),
        quotedOut: Number(formatUnits(quote.amountOut, collateral.decimals)),
        collateralPriceInDebt: priceInDebt,
      }).cost
    : 0

  if (!(deposited > 0)) return null

  const approx = (value: number, symbol = collateral.symbol) =>
    t("common:currency", {
      prefix: t("common:approx.short"),
      value,
      symbol,
    })

  const newNav = nav + deposited - entryCost
  const newSize = getShownSize(pair, {
    nav: newNav,
    leverage,
    collateral,
    debt,
    collateralPriceUsd,
    debtPriceUsd,
  })

  return (
    <>
      <ModalContentDivider />
      <Summary separator={<ModalContentDivider />} mb="-s">
        <SummaryRow
          label={
            entryCost < 0
              ? t("looper.open.entryGain")
              : t("looper.open.entryCost")
          }
          tooltip={t("looper.open.entryTooltip")}
          content={
            <LooperSwapResult
              value={-entryCost}
              base={deposited}
              symbol={collateral.symbol}
            />
          }
          loading={isLoading}
        />
        <SummaryRow
          label={t("looper.deposit.newNetValue")}
          content={approx(newNav)}
          loading={isLoading}
        />
        <SummaryRow
          label={t("looper.deposit.newSize")}
          content={approx(newSize.amount ?? 0, newSize.symbol)}
          loading={isLoading || newSize.amount === null}
        />
        {toLooperBps(slippage) !== position.slippageBps && (
          <LooperTradeLimitRow position={position} slippage={slippage} />
        )}
      </Summary>
    </>
  )
}
