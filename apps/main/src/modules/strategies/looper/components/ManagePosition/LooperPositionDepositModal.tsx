import {
  Alert,
  Box,
  ModalBody,
  ModalContentDivider,
  ModalHeader,
} from "@galacticcouncil/ui/components"
import Big from "big.js"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { useMountedState } from "react-use"

import { useAccountBalances } from "@/api/balances"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { LoopSwapStrip } from "@/modules/strategies/looper/components/LoopSwap/LoopSwapStrip"
import { LooperAmountModal } from "@/modules/strategies/looper/components/ManagePosition/LooperAmountModal"
import { LooperDepositSummary } from "@/modules/strategies/looper/components/ManagePosition/LooperDepositSummary"
import { LooperPositionTitle } from "@/modules/strategies/looper/components/Shared/LooperPositionTitle"
import { type LooperPair } from "@/modules/strategies/looper/config/pairs"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { useLoopSwap } from "@/modules/strategies/looper/hooks/useLoopSwap"
import { DryRunRefusedError } from "@/modules/strategies/looper/hooks/useOpenLooperPosition"
import { usePayMaxBalance } from "@/modules/strategies/looper/hooks/usePayAsset"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"
import { InlineSwap } from "@/modules/trade/swap/components/InlineSwap/InlineSwap"
import { TradeSlippage } from "@/modules/trade/swap/components/SettingsModal/TradeSlippage"
import {
  LOOPER_SLIPPAGE_OPTIONS,
  looperSlippageSchema,
} from "@/states/looperSettings"

type LooperPositionDepositModalProps = {
  pair: LooperPair
  position: LooperPosition
  row: LooperPositionRow
  title: string
  collateralPriceUsd: number
  debtPriceUsd: number
  isPending: boolean
  onSubmit: (input: {
    /** in the collateral */
    amount: string
    /** percent */
    slippage: number
    onSubmitted: () => void
  }) => Promise<unknown>
  onClose: () => void
}

export const LooperPositionDepositModal: React.FC<
  LooperPositionDepositModalProps
> = ({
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
  const display = useResolveAssetDisplay()
  const collateral = display(pair.collateralAssetId)
  const [isSwapStep, setIsSwapStep] = useState(false)
  const [isSwapPending, setIsSwapPending] = useState(false)
  const [swapped, setSwapped] = useState<string>()
  const [slippage, setSlippage] = useState<number | null>(
    position.slippageBps / 100,
  )
  const slippageCheck = looperSlippageSchema.safeParse({ slippage })
  const {
    maxBalance: balance,
    isResolved,
    isError: isFeeError,
  } = usePayMaxBalance(pair)
  const { isBalanceLoading } = useAccountBalances()
  const { swapProps, clampReceived } = useLoopSwap(pair)
  const toAttempt = (value: string) => `${value}:${slippage}`
  const [refusedAttempt, setRefusedAttempt] = useState<string | null>(null)
  const isMounted = useMountedState()

  const submit = async (value: string) => {
    if (!slippageCheck.data) return
    try {
      await onSubmit({
        amount: value,
        slippage: slippageCheck.data.slippage,
        onSubmitted: () => {
          if (isMounted()) onClose()
        },
      })
    } catch (error) {
      if (error instanceof DryRunRefusedError)
        setRefusedAttempt(toAttempt(value))
    }
  }

  return (
    <LooperAmountModal
      title={title}
      customTitle={
        <LooperPositionTitle
          row={row}
          title={t("looper.deposit.title", {
            pair: `${row.collateral.symbol}/${row.debt.symbol}`,
          })}
        />
      }
      cta={t("common:add")}
      step={
        isSwapStep ? (
          <>
            <ModalHeader
              title={t("looper.swap.title", { symbol: collateral.symbol })}
              onBack={isSwapPending ? undefined : () => setIsSwapStep(false)}
            />
            <ModalBody>
              {swapProps && (
                <InlineSwap
                  {...swapProps}
                  onPendingChange={setIsSwapPending}
                  onSuccess={({ amountOut }) => {
                    setSwapped(clampReceived(amountOut))
                    setIsSwapStep(false)
                  }}
                />
              )}
            </ModalBody>
          </>
        ) : undefined
      }
      presetAmount={swapped}
      intro={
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
              description={t("looper.tradeLimit.description")}
              error={slippageCheck.error?.issues[0]?.message}
            />
          </Box>
          <LooperDepositSummary
            pair={pair}
            position={position}
            amount={value}
            collateralPriceUsd={collateralPriceUsd}
            debtPriceUsd={debtPriceUsd}
            slippage={
              slippageCheck.data?.slippage ?? position.slippageBps / 100
            }
          />
          {isFeeError && (
            <Box pt="l">
              <Alert
                variant="warning"
                description={t("looper.feeUnavailable")}
              />
            </Box>
          )}
          {refusedAttempt === toAttempt(value) && !isPending && (
            <Box pt="l">
              <Alert variant="error" description={t("looper.dryRunFailed")} />
            </Box>
          )}
        </>
      )}
      asset={collateral}
      max={balance}
      balance={balance}
      maxLabel={t("common:balance")}
      priceUsd={collateralPriceUsd}
      isPending={isPending}
      isBlocked={!isResolved || !slippageCheck.success}
      isMaxDisabled={!isResolved}
      onSubmit={submit}
      onClose={onClose}
    />
  )
}
