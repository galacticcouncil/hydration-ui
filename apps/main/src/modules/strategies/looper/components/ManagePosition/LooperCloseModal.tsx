import {
  Alert,
  Box,
  LoadingButton,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  Text,
} from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { LooperWithdrawSummary } from "@/modules/strategies/looper/components/ManagePosition/LooperWithdrawSummary"
import { SDetails } from "@/modules/strategies/looper/components/Positions/LooperPositionDetails.styled"
import { BreakdownValue } from "@/modules/strategies/looper/components/Shared/BreakdownValue"
import { LooperDetailStat } from "@/modules/strategies/looper/components/Shared/LooperDetailStat"
import { LooperPnlBreakdown } from "@/modules/strategies/looper/components/Shared/LooperPnlBreakdown"
import { LooperPositionLegs } from "@/modules/strategies/looper/components/Shared/LooperPositionLegs"
import { LooperPositionTitle } from "@/modules/strategies/looper/components/Shared/LooperPositionTitle"
import { useFormatPnl } from "@/modules/strategies/looper/hooks/useFormatPnl"
import { useLooperRewards } from "@/modules/strategies/looper/hooks/useLooperRewards"
import { pnlColor } from "@/modules/strategies/looper/utils/pnl"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"
import { getCloseSale } from "@/modules/strategies/looper/utils/projection"

type LooperCloseModalProps = {
  row: LooperPositionRow
  isPending: boolean
  onSubmit: () => void
  onClose: () => void
}

export const LooperCloseModal: React.FC<LooperCloseModalProps> = ({
  row,
  isPending,
  onSubmit,
  onClose,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const {
    pair,
    position,
    collateral,
    debt,
    collateralPriceUsd,
    debtPriceUsd,
    nav,
    navUsd,
    leverage,
    pnl,
  } = row
  const formatPnl = useFormatPnl()
  const { positions: rewarded, byAddress, prime } = useLooperRewards()
  const hasRewards = rewarded.some((r) => r.address === position.address)
  // a close sweeps no PRIME, and today's share is paid only after the epoch
  const primeStatus = byAddress.get(position.address)?.prime?.status?.kind
  const earnsPrime =
    !!prime && (primeStatus === "earning" || primeStatus === "pendingSnapshot")

  const title = t("looper.close.title", {
    pair: `${collateral.symbol}/${debt.symbol}`,
  })

  return (
    <Modal variant="popup" open onOpenChange={onClose} disableInteractOutside>
      <ModalHeader
        title={title}
        customTitle={<LooperPositionTitle row={row} title={title} />}
      />
      <ModalBody noPadding>
        <SDetails>
          <div>
            <LooperPositionLegs row={row} />
            <LooperDetailStat
              label={t("looper.positions.netValue")}
              value={t("common:currency", {
                value: nav,
                symbol: collateral.symbol,
              })}
              bottom={
                navUsd !== null && t("common:currency", { value: navUsd })
              }
              logoId={collateral.logoId}
            />
            <LooperDetailStat
              label={t("looper.positions.pnl")}
              value={
                pnl ? (
                  <Text as="span" color={pnlColor(pnl.usd)}>
                    <BreakdownValue
                      breakdown={<LooperPnlBreakdown row={row} pnl={pnl} />}
                    >
                      {formatPnl(pnl.usd, "usd", pnl.isApprox)}
                    </BreakdownValue>
                  </Text>
                ) : (
                  t("common:notAvailable")
                )
              }
              bottom={pnl && formatPnl(pnl.percent, "percent", pnl.isApprox)}
              isLoading={row.isPnlLoading}
            />
          </div>
        </SDetails>
        <Box px="xl" pb="xl">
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
              <Alert
                variant="info"
                description={t("looper.rewards.closeNote")}
              />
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
        </Box>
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
