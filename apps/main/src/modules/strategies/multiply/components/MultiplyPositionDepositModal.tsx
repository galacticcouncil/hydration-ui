import { Box } from "@galacticcouncil/ui/components"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { MoneyMarketFundingAlert } from "@/modules/strategies/multiply/components/MoneyMarketFundingAlert"
import { MultiplyAmountModal } from "@/modules/strategies/multiply/components/MultiplyAmountModal"
import { MultiplyDepositSummary } from "@/modules/strategies/multiply/components/MultiplyDepositSummary"
import { type MultiplyPair } from "@/modules/strategies/multiply/config/pairs"
import { useMoneyMarketFunding } from "@/modules/strategies/multiply/hooks/useMoneyMarketFunding"
import { type MultiplyPosition } from "@/modules/strategies/multiply/hooks/useMultiplyPositions"

type Props = {
  pair: MultiplyPair
  position: MultiplyPosition
  title: string
  collateralPriceUsd: number
  debtPriceUsd: number
  isPending: boolean
  /** `withdraw`: what of `amount` comes out of the money market first */
  onSubmit: (amount: string, withdraw: string) => void
  onClose: () => void
}

// Adds to a position from the wallet, then from the money-market supply.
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
          <Box pt="l">
            <MoneyMarketFundingAlert
              funding={funding}
              symbol={collateral.symbol}
            />
          </Box>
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
