import { Box, Button, Flex } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"
import { formatUnits } from "viem"

import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { SDetails } from "@/modules/strategies/looper/components/Positions/LooperPairPositions.styled"
import { LooperPositionOrigin } from "@/modules/strategies/looper/components/Positions/LooperPositionOrigin"
import { LooperPositionTotals } from "@/modules/strategies/looper/components/Positions/LooperPositionTotals"
import { LooperStalledDebtAlert } from "@/modules/strategies/looper/components/Positions/LooperStalledDebtAlert"
import { LooperRewardsClaimLink } from "@/modules/strategies/looper/components/Rewards/LooperRewardsClaimLink"
import { BreakdownValue } from "@/modules/strategies/looper/components/Shared/BreakdownValue"
import { LooperDetailStat } from "@/modules/strategies/looper/components/Shared/LooperDetailStat"
import { LooperHealthFactor } from "@/modules/strategies/looper/components/Shared/LooperHealthFactor"
import { LooperPositionStatus } from "@/modules/strategies/looper/components/Shared/LooperPositionStatus"
import { NetApyValue } from "@/modules/strategies/looper/components/Shared/NetApyValue"
import { Stall } from "@/modules/strategies/looper/config/abi"
import { WAD_DECIMALS } from "@/modules/strategies/looper/config/constants"
import {
  type PositionPrime,
  useLooperRewards,
} from "@/modules/strategies/looper/hooks/useLooperRewards"
import { usePositionEntryPrice } from "@/modules/strategies/looper/hooks/usePositionPnlHistory"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"
import { hasOtherParts } from "@/modules/strategies/looper/utils/totalPnl"
import {
  getLiquidationPrice,
  getPriceChange,
  getShownLeverage,
} from "@/modules/strategies/looper/utils/trade"
import { scaleHuman } from "@/utils/formatting"

type LooperPositionDetailsProps = {
  row: LooperPositionRow
  variant: "modal" | "page"
  onEditTradeLimit: () => void
}

export const LooperPositionDetails: React.FC<LooperPositionDetailsProps> = ({
  row,
  variant,
  onEditTradeLimit,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const display = useResolveAssetDisplay()
  const { byAddress, prime } = useLooperRewards()
  const {
    position,
    pair,
    side,
    collateral,
    debt,
    collateralPriceUsd,
    debtPriceUsd,
    size,
    debtAmount,
    deposited,
  } = row
  const isPage = variant === "page"
  const isProgressShown =
    isPage && (row.status === "building" || row.status === "closing")
  const feeAsset = display(pair.feeAssetId)
  const target = t("looper.positions.target", {
    value: t("cards.looper.leverage", {
      value: getShownLeverage(
        pair,
        Number(formatUnits(position.targetLeverage, WAD_DECIMALS)),
      ),
    }),
  })
  const entryPrice = usePositionEntryPrice(position, side)
  const [traded, tradedPriceUsd] =
    side === "short" ? [debt, debtPriceUsd] : [collateral, collateralPriceUsd]
  const liquidationPrice =
    side &&
    tradedPriceUsd > 0 &&
    row.healthFactor > 0 &&
    isFinite(row.healthFactor)
      ? getLiquidationPrice(side, tradedPriceUsd, row.healthFactor)
      : null

  const cur = (value: number, symbol: string) =>
    t("common:currency", { value, symbol })
  const usd = (value: number) => t("common:currency", { value })
  const fromCurrent = (price: number | null | undefined) =>
    price && tradedPriceUsd > 0 ? (
      <BreakdownValue
        side="bottom"
        tooltipSize="small"
        breakdown={t("looper.trade.currentPriceValue", {
          asset: traded.symbol,
          price: tradedPriceUsd,
        })}
      >
        {t("looper.trade.fromCurrent", {
          change: getPriceChange(tradedPriceUsd, price),
        })}
      </BreakdownValue>
    ) : undefined

  const getPrimeStat = (
    { status, accruingToday, forward }: PositionPrime,
    { symbol, decimals }: { symbol: string; decimals: number },
  ) => {
    const amount = (raw: bigint) => ({
      value: scaleHuman(raw, decimals),
      symbol,
    })
    const claimable =
      forward > 0n
        ? t("looper.rewards.prime.claimable", amount(forward))
        : undefined

    switch (status?.kind) {
      case "earning":
      case "pendingSnapshot":
        return {
          value: t("looper.rewards.prime.perDay", amount(accruingToday)),
          bottom:
            status.kind === "pendingSnapshot"
              ? t("looper.rewards.prime.pendingSnapshot")
              : claimable,
        }
      case "notEarning":
        return {
          value: t("looper.rewards.prime.notEarning"),
          bottom:
            status.reason === "hollar_debt"
              ? t("looper.rewards.prime.reason.hollarDebt")
              : t("looper.rewards.prime.reason.excluded"),
        }
      default:
        return claimable ? { value: claimable, bottom: undefined } : undefined
    }
  }
  const positionPrime = byAddress.get(position.address)?.prime
  const primeStat =
    prime && positionPrime ? getPrimeStat(positionPrime, prime) : undefined

  return (
    <SDetails>
      <div>
        {position.stalled === Stall.TailUnfunded && debtAmount > 0 && (
          <Box sx={{ gridColumn: "1/-1" }}>
            <LooperStalledDebtAlert row={row} />
          </Box>
        )}
        <LooperDetailStat
          label={t("looper.details.collateral")}
          value={cur(size, collateral.symbol)}
          bottom={usd(size * collateralPriceUsd)}
          logoId={collateral.logoId}
        />
        <LooperDetailStat
          label={t("looper.positions.debt")}
          value={cur(debtAmount, debt.symbol)}
          bottom={usd(debtAmount * debtPriceUsd)}
          logoId={debt.logoId}
        />
        {hasOtherParts(row.total) && <LooperPositionTotals row={row} />}
        {side && (
          <>
            <LooperDetailStat
              label={t("looper.trade.entryPrice")}
              value={
                entryPrice.data
                  ? usd(entryPrice.data)
                  : t("common:notAvailable")
              }
              bottom={fromCurrent(entryPrice.data)}
              isLoading={entryPrice.isLoading}
            />
            <LooperDetailStat
              label={t("looper.trade.liquidationPrice")}
              value={
                liquidationPrice === null
                  ? t("common:notAvailable")
                  : usd(liquidationPrice)
              }
              bottom={fromCurrent(liquidationPrice)}
            />
          </>
        )}
        <LooperDetailStat
          label={t("common:healthFactor")}
          value={<LooperHealthFactor value={row.healthFactor} />}
        />
        <LooperDetailStat
          label={t("looper.positions.leverage")}
          value={
            isProgressShown ? (
              <LooperPositionStatus row={row} />
            ) : (
              t("cards.looper.leverage", { value: row.shownLeverage })
            )
          }
          bottom={!(isProgressShown && row.status === "closing") && target}
        />
        {!isPage && (
          <LooperDetailStat
            label={t("looper.open.netApy")}
            value={
              row.netApy !== null &&
              row.supplyApy !== null &&
              row.borrowApy !== null ? (
                <NetApyValue
                  leverage={row.leverage}
                  collateral={collateral}
                  debt={debt}
                  supplyApy={row.supplyApy}
                  borrowApy={row.borrowApy}
                  netApy={row.netApy}
                />
              ) : (
                t("common:notAvailable")
              )
            }
          />
        )}
        <LooperDetailStat
          label={t("looper.positions.deposited")}
          value={
            deposited
              ? cur(deposited.amount, collateral.symbol)
              : t("common:notAvailable")
          }
          bottom={
            deposited && deposited.usd !== null ? usd(deposited.usd) : undefined
          }
          logoId={collateral.logoId}
          isLoading={row.isPnlLoading}
        />
        <LooperDetailStat
          label={t("common:tradeLimit")}
          value={
            <Flex as="span" align="center" gap="s">
              {t("common:percent", { value: position.slippageBps / 100 })}
              <Button
                size="micro"
                uppercase
                outline
                variant="accent"
                onClick={onEditTradeLimit}
              >
                {t("common:edit")}
              </Button>
            </Flex>
          }
        />
        <LooperDetailStat
          label={t("looper.open.feeBudget")}
          value={cur(
            Number(formatUnits(position.feeBudget, feeAsset.decimals)),
            feeAsset.symbol,
          )}
          logoId={feeAsset.logoId}
        />
        {prime && primeStat && (
          <LooperDetailStat
            label={t("looper.rewards.prime.title", { symbol: prime.symbol })}
            value={
              isPage ? (
                <Flex align="center" gap="s" wrap>
                  {primeStat.value}
                  <LooperRewardsClaimLink />
                </Flex>
              ) : (
                primeStat.value
              )
            }
            bottom={primeStat.bottom}
          />
        )}
        {isPage && <LooperPositionOrigin position={position} />}
      </div>
    </SDetails>
  )
}
