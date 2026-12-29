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
  ValueStatsLabel,
} from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"
import { formatUnits } from "viem"

import {
  HealthFactorNumber,
  HF_UNBOUNDED,
} from "@/modules/money-market/health-factor/HealthFactorNumber"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { LooperWithdrawSummary } from "@/modules/strategies/looper/components/ManagePosition/LooperWithdrawSummary"
import { BreakdownValue } from "@/modules/strategies/looper/components/Shared/BreakdownValue"
import { LooperPnlBreakdown } from "@/modules/strategies/looper/components/Shared/LooperPnlBreakdown"
import { LooperPositionTitle } from "@/modules/strategies/looper/components/Shared/LooperPositionTitle"
import { WAD_DECIMALS } from "@/modules/strategies/looper/config/constants"
import { type LooperPair } from "@/modules/strategies/looper/config/pairs"
import { useFormatPnl } from "@/modules/strategies/looper/hooks/useFormatPnl"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { useLooperRewards } from "@/modules/strategies/looper/hooks/useLooperRewards"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"
import { getCloseSale } from "@/modules/strategies/looper/utils/projection"
import { getShownLeverage } from "@/modules/strategies/looper/utils/trade"

type LooperCloseModalProps = {
  pair: LooperPair
  position: LooperPosition
  row: LooperPositionRow
  collateralPriceUsd: number
  debtPriceUsd: number
  isPending: boolean
  onSubmit: () => void
  onClose: () => void
}

export const LooperCloseModal: React.FC<LooperCloseModalProps> = ({
  pair,
  position,
  row,
  collateralPriceUsd,
  debtPriceUsd,
  isPending,
  onSubmit,
  onClose,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const { pnl, debtAmount, side } = row
  const formatPnl = useFormatPnl()
  const display = useResolveAssetDisplay()
  const collateral = display(pair.collateralAssetId)
  const debt = display(pair.debtAssetId)
  const { positions: rewarded, byAddress, prime } = useLooperRewards()
  const hasRewards = rewarded.some((r) => r.address === position.address)
  // a close sweeps no PRIME, and today's share is paid only after the epoch
  const primeStatus = byAddress.get(position.address)?.prime?.status?.kind
  const earnsPrime =
    !!prime && (primeStatus === "earning" || primeStatus === "pendingSnapshot")

  const nav = Number(formatUnits(position.nav, collateral.decimals))
  const leverage = Number(formatUnits(position.leverage, WAD_DECIMALS))
  const size = nav * leverage
  const hf =
    position.healthFactor >= 2n ** 255n
      ? HF_UNBOUNDED
      : formatUnits(position.healthFactor, WAD_DECIMALS)

  const cur = (value: number, symbol: string) =>
    t("common:currency", { value, symbol })
  const usd = (value: number) => t("common:currency", { value })
  const stat = (
    label: React.ReactNode,
    value: React.ReactNode,
    bottom?: string,
    isLoading?: boolean,
  ) => (
    <ValueStats
      wrap
      size="small"
      font="secondary"
      isLoading={isLoading}
      customLabel={<ValueStatsLabel>{label}</ValueStatsLabel>}
      customValue={
        <Text fs="p3" fw={500} lh={1}>
          {value}
        </Text>
      }
      bottomLabel={bottom}
    />
  )

  const collateralStat = stat(
    side === "long" ? t("looper.trade.size") : t("looper.open.totalCollateral"),
    cur(size, collateral.symbol),
    usd(size * collateralPriceUsd),
  )
  const debtStat = stat(
    side === "short" ? t("looper.trade.size") : t("looper.trade.borrowed"),
    cur(debtAmount, debt.symbol),
    usd(debtAmount * debtPriceUsd),
  )

  const title = t("looper.close.title", {
    pair: `${collateral.symbol}/${debt.symbol}`,
  })

  return (
    <Modal variant="popup" open onOpenChange={onClose} disableInteractOutside>
      <ModalHeader
        title={title}
        customTitle={<LooperPositionTitle row={row} title={title} />}
      />
      <ModalBody>
        <Grid columns={2} gap="l" pb="l">
          {side === "short" ? (
            <>
              {debtStat}
              {collateralStat}
            </>
          ) : (
            <>
              {collateralStat}
              {debtStat}
            </>
          )}
          {stat(
            t("looper.positions.netValue"),
            cur(nav, collateral.symbol),
            usd(nav * collateralPriceUsd),
          )}
          {stat(
            t("looper.positions.pnl"),
            <BreakdownValue
              breakdown={pnl && <LooperPnlBreakdown row={row} pnl={pnl} />}
            >
              {pnl
                ? formatPnl(pnl.usd, "usd", pnl.isApprox)
                : t("common:notAvailable")}
            </BreakdownValue>,
            pnl ? formatPnl(pnl.percent, "percent", pnl.isApprox) : undefined,
            row.isPnlLoading,
          )}
          {stat(
            t("looper.positions.leverage"),
            t("cards.looper.leverage", {
              value: getShownLeverage(pair, leverage),
            }),
          )}
          {stat(t("common:healthFactor"), <HealthFactorNumber value={hf} />)}
        </Grid>
        <LooperWithdrawSummary
          pair={pair}
          position={position}
          sale={getCloseSale({ nav, leverage })}
          partial={null}
          collateralPriceUsd={collateralPriceUsd}
          debtPriceUsd={debtPriceUsd}
        />
        {hasRewards && (
          <Box pt="m">
            <Alert variant="info" description={t("looper.rewards.closeNote")} />
          </Box>
        )}
        {earnsPrime && prime && (
          <Box pt="m">
            <Alert
              variant="info"
              description={t("looper.rewards.closePrimeNote", {
                symbol: prime.symbol,
              })}
            />
          </Box>
        )}
      </ModalBody>
      <ModalFooter>
        <LoadingButton
          size="large"
          width="100%"
          isLoading={isPending}
          disabled={isPending}
          onClick={onSubmit}
        >
          {t("looper.close.cta")}
        </LoadingButton>
      </ModalFooter>
    </Modal>
  )
}
