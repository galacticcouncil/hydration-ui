import {
  Alert,
  Box,
  Grid,
  LoadingButton,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  Text,
  ValueStats,
} from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"
import { formatUnits } from "viem"

import {
  HealthFactorNumber,
  HF_UNBOUNDED,
} from "@/modules/money-market/health-factor/HealthFactorNumber"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { MultiplyWithdrawSummary } from "@/modules/strategies/multiply/components/MultiplyWithdrawSummary"
import { WAD_DECIMALS } from "@/modules/strategies/multiply/config/constants"
import { type MultiplyPair } from "@/modules/strategies/multiply/config/pairs"
import { type MultiplyPosition } from "@/modules/strategies/multiply/hooks/useMultiplyPositions"
import { useMultiplyRewards } from "@/modules/strategies/multiply/hooks/useMultiplyRewards"
import { toShownPnl } from "@/modules/strategies/multiply/utils/pnl"
import { getShownLeverage } from "@/modules/strategies/multiply/utils/trade"

type MultiplyCloseModalProps = {
  pair: MultiplyPair
  position: MultiplyPosition
  // set for a directional trade, whose PnL is in USD; null while unknown
  directionalPnl?: { usd: number; percent: number } | null
  collateralPriceUsd: number
  debtPriceUsd: number
  isPending: boolean
  onSubmit: () => void
  onClose: () => void
}

// Confirms a full exit: the same payout a max withdraw shows, no amount to enter.
export const MultiplyCloseModal: React.FC<MultiplyCloseModalProps> = ({
  pair,
  position,
  directionalPnl,
  collateralPriceUsd,
  debtPriceUsd,
  isPending,
  onSubmit,
  onClose,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const display = useResolveAssetDisplay()
  const collateral = display(pair.collateralAssetId)
  const debt = display(pair.debtAssetId)
  const { positions: rewarded, byAddress, prime } = useMultiplyRewards()
  const hasRewards = rewarded.some((r) => r.address === position.address)
  // a close sweeps no PRIME, and today's share is paid only after the epoch
  const primeStatus = byAddress.get(position.address)?.prime?.status?.kind
  const earnsPrime =
    !!prime && (primeStatus === "earning" || primeStatus === "pendingSnapshot")

  // same figures the position card shows, so the user sees what they exit
  const nav = Number(formatUnits(position.nav, collateral.decimals))
  const pnl = Number(formatUnits(position.pnl, collateral.decimals))
  const leverage = Number(formatUnits(position.leverage, WAD_DECIMALS))
  const size = nav * leverage
  const debtAmount =
    debtPriceUsd > 0 ? ((size - nav) * collateralPriceUsd) / debtPriceUsd : 0
  const hf =
    position.healthFactor >= 2n ** 255n
      ? HF_UNBOUNDED
      : formatUnits(position.healthFactor, WAD_DECIMALS)

  const cur = (value: number, symbol: string, signed = false) =>
    t("common:currency", {
      prefix: signed && value > 0 ? "+" : "",
      value,
      symbol,
    })
  const usd = (value: number) => t("common:currency", { value })
  const stat = (label: string, value: React.ReactNode, bottom?: string) => (
    <ValueStats
      wrap
      size="small"
      font="secondary"
      label={label}
      customValue={
        <Text fs="p3" fw={500} lh={1}>
          {value}
        </Text>
      }
      bottomLabel={bottom}
    />
  )

  return (
    <Modal variant="popup" open onOpenChange={onClose} disableInteractOutside>
      <ModalHeader
        title={t("multiply.close.title", {
          pair: `${collateral.symbol}/${debt.symbol}`,
        })}
      />
      <ModalBody>
        <Grid columns={2} gap="l" pb="l">
          {stat(
            t("multiply.details.collateral"),
            cur(size, collateral.symbol),
            usd(size * collateralPriceUsd),
          )}
          {stat(
            t("multiply.details.debt"),
            cur(debtAmount, debt.symbol),
            usd(debtAmount * debtPriceUsd),
          )}
          {stat(
            t("multiply.positions.netValue"),
            cur(nav, collateral.symbol),
            usd(nav * collateralPriceUsd),
          )}
          {directionalPnl === undefined
            ? stat(
                t("multiply.positions.pnl"),
                cur(pnl, collateral.symbol, true),
                usd(toShownPnl(pnl * collateralPriceUsd).value),
              )
            : stat(
                t("multiply.positions.pnl"),
                directionalPnl
                  ? t("common:currency", toShownPnl(directionalPnl.usd))
                  : t("common:notAvailable"),
                directionalPnl
                  ? t("common:percent", toShownPnl(directionalPnl.percent))
                  : undefined,
              )}
          {stat(
            t("multiply.positions.leverage"),
            t("cards.multiply.leverage", {
              value: getShownLeverage(pair, leverage),
            }),
          )}
          {stat(t("common:healthFactor"), <HealthFactorNumber value={hf} />)}
        </Grid>
        <MultiplyWithdrawSummary
          pair={pair}
          position={position}
          amount={formatUnits(position.nav, collateral.decimals)}
          isMax
          collateralPriceUsd={collateralPriceUsd}
          debtPriceUsd={debtPriceUsd}
        />
        <Box pt="l">
          <Alert
            variant="info"
            description={t("multiply.withdraw.maxNote", { debt: debt.symbol })}
          />
        </Box>
        {hasRewards && (
          <Box pt="m">
            <Alert
              variant="info"
              description={t("multiply.rewards.closeNote")}
            />
          </Box>
        )}
        {earnsPrime && prime && (
          <Box pt="m">
            <Alert
              variant="info"
              description={t("multiply.rewards.closePrimeNote", {
                symbol: prime.symbol,
              })}
            />
          </Box>
        )}
      </ModalBody>
      {/* the modal draws its own border between body and footer */}
      <ModalFooter>
        <LoadingButton
          size="large"
          width="100%"
          isLoading={isPending}
          disabled={isPending}
          onClick={onSubmit}
        >
          {t("multiply.close.cta")}
        </LoadingButton>
      </ModalFooter>
    </Modal>
  )
}
