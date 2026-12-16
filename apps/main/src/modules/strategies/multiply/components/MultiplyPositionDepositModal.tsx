import {
  Alert,
  Box,
  ModalBody,
  ModalHeader,
} from "@galacticcouncil/ui/components"
import Big from "big.js"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { useAccountBalances } from "@/api/balances"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { LoopSwapStep } from "@/modules/strategies/multiply/components/LoopSwapStep"
import { LoopSwapStrip } from "@/modules/strategies/multiply/components/LoopSwapStrip"
import { useMoneyMarketFundingAlerts } from "@/modules/strategies/multiply/components/moneyMarketFundingAlerts"
import { MultiplyAmountModal } from "@/modules/strategies/multiply/components/MultiplyAmountModal"
import { MultiplyDepositSummary } from "@/modules/strategies/multiply/components/MultiplyDepositSummary"
import { type MultiplyPair } from "@/modules/strategies/multiply/config/pairs"
import { useIsLoopSwapCapable } from "@/modules/strategies/multiply/hooks/useLoopEntry"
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
  onSubmit: (input: {
    /** in the collateral */
    amount: string
    withdraw: string
  }) => void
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
  const [isSwapStep, setIsSwapStep] = useState(false)
  const [isSwapPending, setIsSwapPending] = useState(false)
  // what a swap bought
  const [swapped, setSwapped] = useState<string>()
  const isSwapCapable = useIsLoopSwapCapable(pair)
  const funding = useMoneyMarketFunding(pair, amount)
  const { isBalanceLoading } = useAccountBalances()
  const fundingAlerts = useMoneyMarketFundingAlerts(funding, collateral.symbol)

  return (
    <MultiplyAmountModal
      title={title}
      cta={t("multiply.deposit.cta")}
      step={
        isSwapStep ? (
          <>
            <ModalHeader
              title={t("multiply.swap.title", { symbol: collateral.symbol })}
              onBack={isSwapPending ? undefined : () => setIsSwapStep(false)}
            />
            <ModalBody>
              <LoopSwapStep
                pair={pair}
                onPendingChange={setIsSwapPending}
                onSwapped={(received) => {
                  setSwapped(received)
                  setIsSwapStep(false)
                }}
              />
            </ModalBody>
          </>
        ) : undefined
      }
      presetAmount={swapped}
      intro={
        // only to someone holding none of the collateral
        isSwapCapable &&
        !isBalanceLoading &&
        Big(funding.balance).eq(0) && (
          <LoopSwapStrip
            collateral={collateral}
            onSwap={() => setIsSwapStep(true)}
          />
        )
      }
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
      onSubmit={(value) =>
        onSubmit({ amount: value, withdraw: funding.fromMoneyMarket })
      }
      onClose={onClose}
    />
  )
}
