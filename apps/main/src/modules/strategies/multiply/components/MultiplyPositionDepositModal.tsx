import { Alert, Box } from "@galacticcouncil/ui/components"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { useMoneyMarketFundingAlerts } from "@/modules/strategies/multiply/components/moneyMarketFundingAlerts"
import { MultiplyAmountModal } from "@/modules/strategies/multiply/components/MultiplyAmountModal"
import { MultiplyDepositSummary } from "@/modules/strategies/multiply/components/MultiplyDepositSummary"
import { type MultiplyPair } from "@/modules/strategies/multiply/config/pairs"
import { useMoneyMarketFunding } from "@/modules/strategies/multiply/hooks/useMoneyMarketFunding"
import { type MultiplyPosition } from "@/modules/strategies/multiply/hooks/useMultiplyPositions"
import { pickAlerts } from "@/modules/strategies/multiply/utils/alerts"

type Props = {
  pair: MultiplyPair
  position: MultiplyPosition
  title: string
  collateralPriceUsd: number
  debtPriceUsd: number
  isPending: boolean
  onSubmit: (amount: string, withdraw: string) => void
  onClose: () => void
}

export const MultiplyPositionDepositModal: React.FC<Props> = ({
  pair,
  position,
  title,
  collateralPriceUsd,
  debtPriceUsd,
  isPending,
  onSubmit,
  onClose,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const display = useResolveAssetDisplay()
  const collateral = display(pair.collateralAssetId)
  const [amount, setAmount] = useState("")
  const funding = useMoneyMarketFunding(pair, amount)
  const fundingAlerts = useMoneyMarketFundingAlerts(funding, collateral.symbol)

  return (
    <MultiplyAmountModal
      title={title}
      cta={t("multiply.deposit.cta")}
      summary={(value) => (
        <>
          <MultiplyDepositSummary
            pair={pair}
            position={position}
            amount={value}
            collateralPriceUsd={collateralPriceUsd}
            debtPriceUsd={debtPriceUsd}
            fromMoneyMarket={funding.withdraws ? funding.fromMoneyMarket : null}
          />
          {pickAlerts(fundingAlerts).map((alert) => (
            <Box key={alert.description} pt="l">
              <Alert {...alert} />
            </Box>
          ))}
        </>
      )}
      asset={collateral}
      max={funding.max}
      balance={funding.balance}
      maxLabel={t("common:balance")}
      priceUsd={collateralPriceUsd}
      isPending={isPending}
      isBlocked={!funding.isResolved || funding.isBlocked}
      onAmountChange={setAmount}
      onSubmit={(value) => onSubmit(value, funding.fromMoneyMarket)}
      onClose={onClose}
    />
  )
}
