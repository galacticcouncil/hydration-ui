import {
  Box,
  ModalBody,
  ModalContentDivider,
  ModalHeader,
} from "@galacticcouncil/ui/components"
import Big from "big.js"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { useAccountBalances } from "@/api/balances"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { LoopSwapStep } from "@/modules/strategies/multiply/components/LoopSwapStep"
import { LoopSwapStrip } from "@/modules/strategies/multiply/components/LoopSwapStrip"
import { MultiplyAmountModal } from "@/modules/strategies/multiply/components/MultiplyAmountModal"
import { MultiplyDepositSummary } from "@/modules/strategies/multiply/components/MultiplyDepositSummary"
import { type MultiplyPair } from "@/modules/strategies/multiply/config/pairs"
import { type MultiplyPosition } from "@/modules/strategies/multiply/hooks/useMultiplyPositions"
import { usePayMaxBalance } from "@/modules/strategies/multiply/hooks/usePayAsset"
import { TradeSlippage } from "@/modules/trade/swap/components/SettingsModal/TradeSlippage"
import {
  LOOPER_SLIPPAGE_OPTIONS,
  looperSlippageSchema,
} from "@/states/looperSettings"

type MultiplyPositionDepositModalProps = {
  pair: MultiplyPair
  position: MultiplyPosition
  title: string
  collateralPriceUsd: number
  debtPriceUsd: number
  isPending: boolean
  onSubmit: (input: {
    /** in the collateral */
    amount: string
    /** percent */
    slippage: number
  }) => void
  onClose: () => void
}

export const MultiplyPositionDepositModal: React.FC<
  MultiplyPositionDepositModalProps
> = ({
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
  const [isSwapStep, setIsSwapStep] = useState(false)
  const [isSwapPending, setIsSwapPending] = useState(false)
  // what a swap bought
  const [swapped, setSwapped] = useState<string>()
  const [slippage, setSlippage] = useState<number | null>(
    position.slippageBps / 100,
  )
  const slippageCheck = looperSlippageSchema.safeParse({ slippage })
  const { maxBalance: balance, isResolved } = usePayMaxBalance(pair)
  const { isBalanceLoading } = useAccountBalances()

  return (
    <MultiplyAmountModal
      title={title}
      cta={t("common:add")}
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
        !isBalanceLoading &&
        Big(balance).eq(0) && (
          <LoopSwapStrip
            collateral={collateral}
            onSwap={() => setIsSwapStep(true)}
          />
        )
      }
      summary={(value) => (
        <>
          <ModalContentDivider />
          <Box py="l">
            <TradeSlippage
              label={t("common:tradeLimit")}
              slippage={slippage}
              options={LOOPER_SLIPPAGE_OPTIONS}
              onSlippageChange={setSlippage}
              description={t("multiply.tradeLimit.description")}
              error={slippageCheck.error?.issues[0]?.message}
            />
          </Box>
          <MultiplyDepositSummary
            pair={pair}
            position={position}
            amount={value}
            collateralPriceUsd={collateralPriceUsd}
            debtPriceUsd={debtPriceUsd}
            slippage={
              slippageCheck.data?.slippage ?? position.slippageBps / 100
            }
          />
        </>
      )}
      asset={collateral}
      max={balance}
      balance={balance}
      maxLabel={t("common:balance")}
      priceUsd={collateralPriceUsd}
      isPending={isPending}
      isBlocked={!isResolved || !slippageCheck.success}
      onSubmit={(value) =>
        slippageCheck.data &&
        onSubmit({ amount: value, slippage: slippageCheck.data.slippage })
      }
      onClose={onClose}
    />
  )
}
