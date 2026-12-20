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
import { LooperWithdrawSummary } from "@/modules/strategies/looper/components/ManagePosition/LooperWithdrawSummary"
import { WAD_DECIMALS } from "@/modules/strategies/looper/config/constants"
import { type LooperPair } from "@/modules/strategies/looper/config/pairs"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { useLooperRewards } from "@/modules/strategies/looper/hooks/useLooperRewards"
import { toShownPnl } from "@/modules/strategies/looper/utils/pnl"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"
import { getShownLeverage } from "@/modules/strategies/looper/utils/trade"

type LooperCloseModalProps = {
  pair: LooperPair
  position: LooperPosition
  directionalPnl?: LooperPositionRow["pnl"]
  collateralPriceUsd: number
  debtPriceUsd: number
  isPending: boolean
  onSubmit: () => void
  onClose: () => void
}

export const LooperCloseModal: React.FC<LooperCloseModalProps> = ({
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
  const { positions: rewarded, byAddress, prime } = useLooperRewards()
  const hasRewards = rewarded.some((r) => r.address === position.address)
  // a close sweeps no PRIME, and today's share is paid only after the epoch
  const primeStatus = byAddress.get(position.address)?.prime?.status?.kind
  const earnsPrime =
    !!prime && (primeStatus === "earning" || primeStatus === "pendingSnapshot")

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
        title={t("looper.close.title", {
          pair: `${collateral.symbol}/${debt.symbol}`,
        })}
      />
      <ModalBody>
        <Grid columns={2} gap="l" pb="l">
          {stat(
            t("looper.details.collateral"),
            cur(size, collateral.symbol),
            usd(size * collateralPriceUsd),
          )}
          {stat(
            t("looper.details.debt"),
            cur(debtAmount, debt.symbol),
            usd(debtAmount * debtPriceUsd),
          )}
          {stat(
            t("looper.positions.netValue"),
            cur(nav, collateral.symbol),
            usd(nav * collateralPriceUsd),
          )}
          {directionalPnl === undefined
            ? stat(
                t("looper.positions.pnl"),
                cur(pnl, collateral.symbol, true),
                usd(toShownPnl(pnl * collateralPriceUsd).value),
              )
            : stat(
                t("looper.positions.pnl"),
                directionalPnl
                  ? t("common:currency", toShownPnl(directionalPnl.usd ?? 0))
                  : t("common:notAvailable"),
                directionalPnl
                  ? t("common:percent", toShownPnl(directionalPnl.percent))
                  : undefined,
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
          amount={formatUnits(position.nav, collateral.decimals)}
          isMax
          collateralPriceUsd={collateralPriceUsd}
          debtPriceUsd={debtPriceUsd}
        />
        <Box pt="l">
          <Alert
            variant="info"
            description={t("looper.withdraw.maxNote", { debt: debt.symbol })}
          />
        </Box>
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
