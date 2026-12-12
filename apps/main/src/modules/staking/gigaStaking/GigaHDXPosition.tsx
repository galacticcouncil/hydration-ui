import { InfinityIcon } from "@galacticcouncil/ui/assets/icons"
import {
  Alert,
  Amount,
  Box,
  Button,
  Flex,
  Paper,
  Separator,
  Stack,
  Text,
  ValueStats,
} from "@galacticcouncil/ui/components"
import { getToken, pxToRem } from "@galacticcouncil/ui/utils"
import { HDX_ERC20_ASSET_ID } from "@galacticcouncil/utils"
import { HOLLAR_ASSET_ID } from "@galacticcouncil/utils"
import { useAccount } from "@galacticcouncil/web3-connect"
import { useQuery } from "@tanstack/react-query"
import Big from "big.js"
import { useMemo, useState } from "react"
import { Trans, useTranslation } from "react-i18next"

import {
  claimableVotingRewardsQuery,
  gigaAccountStakesQuery,
  useGigaAccountBalance,
  useGigaStakeExchangeRate,
} from "@/api/gigaStake"
import { spotPriceQuery } from "@/api/spotPrice"
import { AssetLogo } from "@/components/AssetLogo"
import { useDisplayAssetPrice } from "@/components/AssetPrice"
import { MAX_DISPLAY_HF } from "@/modules/money-market/constants"
import { useFormattedHealthFactor } from "@/modules/money-market/health-factor/useFormattedHealthFactor"
import { GigaHDXBorrowModal } from "@/modules/staking/gigaStaking/borrow/GigaHDXBorrowModal"
import { GigaHDXDocLink } from "@/modules/staking/gigaStaking/GigaHDXDocLink"
import { useClaimAndCompound } from "@/modules/staking/gigaStaking/GigaHDXPosition.utils"
import { SChartLegendContainer } from "@/modules/staking/gigaStaking/GigaStaking.styled"
import { getLiquidationRisk } from "@/modules/staking/gigaStaking/liquidationRisk"
import { GigaHDXRepayModal } from "@/modules/staking/gigaStaking/repay/GigaHDXRepayModal"
import { GigaHDXSupplyInfo } from "@/modules/staking/gigaStaking/supplyInfo/GigaHDXSupplyInfo"
import { useGigaBorrowSummary } from "@/modules/staking/gigaStaking/useGigaBorrowSummary"
import { useAssets } from "@/providers/assetsProvider"
import { useRpcProvider } from "@/providers/rpcProvider"
import { scaleHuman } from "@/utils/formatting"

const GIGAHDX_MIN_REWARDS_VISIBLE = 0.1

/** Projected HF below this turns the market-below-average alert red. */
const DANGER_PROJECTED_HF = 1.05

export const GigaHDXPosition = () => {
  const { t } = useTranslation(["staking", "common", "borrow"])
  const [borrowModalOpen, setBorrowModalOpen] = useState(false)

  const { getAssetWithFallback, native } = useAssets()

  const [repayModalOpen, setRepayModalOpen] = useState(false)
  const ghdxMeta = getAssetWithFallback(HDX_ERC20_ASSET_ID)
  const { data: exchangeRate, isLoading: isExchangeRateLoading } =
    useGigaStakeExchangeRate()

  const { data: gigaBorrowSummary, isLoading } = useGigaBorrowSummary()
  const {
    borrowableHollar,
    maxBorrowableHollar,
    account,
    hdxReserve,
    hollarReserve,
    hollarPosition,
  } = gigaBorrowSummary ?? {}

  const debt = hollarPosition?.variableBorrows || "0"
  const totalBorrowCapacity = Big(debt).plus(borrowableHollar || "0")
  const usedBorrowingPower = totalBorrowCapacity.gt(0)
    ? Big(debt).div(totalBorrowCapacity).times(100).toNumber()
    : 0

  const rpc = useRpcProvider()
  const { data: spotPriceData } = useQuery(
    spotPriceQuery(rpc, native.id, HOLLAR_ASSET_ID),
  )

  const { data: gigaAccountBalance, isLoading: isGigaAccountBalanceLoading } =
    useGigaAccountBalance()
  const gigaHdxBalanceHuman = scaleHuman(
    gigaAccountBalance?.total ?? 0n,
    ghdxMeta.decimals,
  )
  const gigaHdxBalance = Big(gigaHdxBalanceHuman)
    .times(exchangeRate?.toString() || "0")
    .toString()

  const [gigaHdxBalanceUsd, { isLoading: isGigaHdxBalanceUsdLoading }] =
    useDisplayAssetPrice(native.id, gigaHdxBalance)

  const liquidationPriceHollarPerHdx = useMemo(() => {
    if (!account || !hdxReserve) return null

    const debtHollar = Big(debt)
    if (debtHollar.lte(0)) return null

    const qtyCollateral = Big(gigaHdxBalanceHuman)
    if (qtyCollateral.lte(0)) return null

    if (Big(hdxReserve.liquidationThreshold).eq(0)) return null

    const lt =
      account.eModeCategoryId !== 0 &&
      account.eModeCategoryId === hdxReserve.eModeCategoryId
        ? hdxReserve.eModeLiquidationThreshold
        : hdxReserve.liquidationThreshold

    const ltNum = Big(lt || "0")
    if (ltNum.lte(0)) return null

    const liqPxHollarPerGhdx = debtHollar.div(qtyCollateral.times(ltNum))

    const rate = Big(exchangeRate?.toString() || "0")
    if (rate.lte(0)) return null

    return liqPxHollarPerGhdx.div(rate)
  }, [account, hdxReserve, debt, gigaHdxBalanceHuman, exchangeRate])
  const hasDebt = Big(debt).gt(0)

  const liquidationRisk = useMemo(() => {
    if (!liquidationPriceHollarPerHdx || !account || !hdxReserve) return null

    const rate = Big(exchangeRate?.toString() || "0")
    if (rate.lte(0)) return null

    const healthFactor = Big(account.healthFactor)
    if (healthFactor.lte(0)) return null

    return getLiquidationRisk({
      healthFactor,
      oraclePrice: Big(hdxReserve.priceInUsd).div(rate),
      spotPrice: spotPriceData?.spotPrice ? Big(spotPriceData.spotPrice) : null,
      liquidationPrice: liquidationPriceHollarPerHdx,
    })
  }, [
    liquidationPriceHollarPerHdx,
    account,
    hdxReserve,
    exchangeRate,
    spotPriceData?.spotPrice,
  ])

  const { healthFactor } = useFormattedHealthFactor(
    account?.healthFactor || "-1",
  )
  // Colour by where HF is heading once the oracle catches up with spot.
  const { healthFactorColor } = useFormattedHealthFactor(
    liquidationRisk?.riskHf.toString() || account?.healthFactor || "-1",
  )

  return (
    <>
      <Paper>
        <Flex
          align="center"
          py={["l", "xl"]}
          px={["m", "xl"]}
          pb="l"
          gap="base"
        >
          <AssetLogo id={ghdxMeta.id} />

          <Flex direction="column" justify="space-between" gap="xs">
            <Text
              font="primary"
              fw={500}
              fs={["p6", "base"]}
              lh={1}
              color={getToken("text.high")}
            >
              {t("gigaStaking.position.title")}
            </Text>
            <Text
              fs={[pxToRem(9), "p6"]}
              lh={1}
              color={getToken("text.medium")}
            >
              {t("gigaStaking.position.desc")}
            </Text>
          </Flex>

          <Amount
            value={
              <Text
                font="primary"
                fs={["p3", "p3", "p3", "h6"]}
                lh={1}
                fw={500}
                color={getToken("text.tint.secondary")}
              >
                {t("common:currency", {
                  value: Big(gigaHdxBalanceHuman)
                    .times(exchangeRate?.toString() || "0")
                    .toString(),
                  symbol: native.symbol,
                })}
              </Text>
            }
            displayValue={t("gigaStaking.position.underlying.value", {
              value: gigaHdxBalanceHuman,
              displayValue: gigaHdxBalanceUsd,
              symbol: ghdxMeta.symbol,
            })}
            isLoading={
              isGigaAccountBalanceLoading ||
              isExchangeRateLoading ||
              isGigaHdxBalanceUsdLoading
            }
            sx={{ ml: "auto", textAlign: "right" }}
          />
        </Flex>

        {hasDebt && (
          <>
            <Separator />
            <Stack
              direction={["column", "column", "column", "row"]}
              gap={["xl", null]}
              justify="start"
              py={["l", "l"]}
              px={["m", "xl"]}
              separated
            >
              {hasDebt && (
                <ValueStats
                  size="small"
                  label={t("borrow:healthFactor")}
                  wrap={[false, false, false, true]}
                  isLoading={isLoading}
                  customValue={
                    <Text
                      font="primary"
                      fw={500}
                      fs={["p3", "p3", "h7"]}
                      lh={1}
                      sx={{ color: healthFactorColor }}
                    >
                      {healthFactor !== "-1" &&
                      Big(healthFactor).lte(MAX_DISPLAY_HF) ? (
                        healthFactor
                      ) : (
                        <InfinityIcon />
                      )}
                    </Text>
                  }
                />
              )}
              {hasDebt && (
                <LiquidationPrice
                  isLoading={isLoading}
                  liquidationPriceHollarPerHdx={liquidationPriceHollarPerHdx}
                  bufferPct={liquidationRisk?.bufferPct ?? null}
                  symbol={`${hollarReserve?.symbol ?? ""}/${native.symbol}`}
                />
              )}
            </Stack>
            {liquidationRisk && (
              <LiquidationRiskAlert liquidationRisk={liquidationRisk} />
            )}
          </>
        )}
        <Separator />
        <Box
          m={["l", "xl"]}
          p={["m", "xl"]}
          minWidth="300px"
          bg={getToken("surfaces.containers.dim.dimOnBg")}
          borderRadius="xl"
          flex={1}
          asChild
        >
          <Flex direction="column" gap="l">
            <Flex justify="space-between" align="center">
              <Text
                font="primary"
                fw={500}
                fs={["p3", "p3", "base"]}
                lh={1}
                color={getToken("text.high")}
              >
                {t("gigaStaking.position.borrows.title")}
              </Text>

              <Text fw={500} fs="p5" lh={1} color={getToken("text.medium")}>
                <Trans
                  t={t}
                  i18nKey="gigaStaking.position.borrow.apy"
                  values={{
                    value: Number(hollarReserve?.variableBorrowApy ?? 0) * 100,
                  }}
                >
                  <Text as="span" color={getToken("text.high")} />
                </Trans>
              </Text>
            </Flex>

            <Separator />

            <Stack
              direction={["column", "column", "column", "column", "row"]}
              gap={["xl", null]}
              justify="space-between"
              separated
            >
              {hasDebt && (
                <Flex
                  justify="space-between"
                  align="center"
                  gap="base"
                  flex={1}
                >
                  <Flex direction="column">
                    <Amount
                      label={
                        <Text fs="p6" lh={1} color={getToken("text.medium")}>
                          {t("borrow:debt")}
                        </Text>
                      }
                      value={
                        <Text
                          font="primary"
                          fs={["p3", "p3", "base"]}
                          lh={1}
                          fw={500}
                          color={getToken("text.high")}
                        >
                          {t("common:currency", {
                            value: debt,
                            symbol: hollarReserve?.symbol,
                          })}
                        </Text>
                      }
                      displayValue={t("common:currency", {
                        value: hollarPosition?.variableBorrowsUsd || "0",
                      })}
                    />
                    <Text fs="p6" fw={400} color={getToken("text.high")}>
                      {t("gigaStaking.position.borrows.power", {
                        value: usedBorrowingPower,
                      })}
                    </Text>
                  </Flex>

                  <Button
                    variant="secondary"
                    disabled={!hasDebt}
                    onClick={() => setRepayModalOpen(true)}
                  >
                    {t("common:repay")}
                  </Button>
                </Flex>
              )}

              <Flex justify="space-between" align="center" gap="base" flex={1}>
                <Amount
                  label={
                    <Text fs="p6" lh={1} color={getToken("text.medium")}>
                      {t("gigaStaking.borrow.label")}
                    </Text>
                  }
                  value={
                    <Text
                      font="primary"
                      fs={["p3", "p3", "base"]}
                      lh={1}
                      fw={500}
                      color={getToken("text.high")}
                    >
                      {t("common:currency", {
                        value: maxBorrowableHollar || "0",
                        symbol: hollarReserve?.symbol,
                      })}
                    </Text>
                  }
                  displayValue={t("common:currency", {
                    value: Big(maxBorrowableHollar || "0")
                      .times(hollarReserve?.priceInUsd || "0")
                      .toString(),
                  })}
                />
                <Button
                  disabled={Big(maxBorrowableHollar || "0").lte(0)}
                  onClick={() => setBorrowModalOpen(true)}
                >
                  {t("common:borrow")}
                </Button>
              </Flex>
            </Stack>
          </Flex>
        </Box>

        <ClaimableRewards gigaHdxBalanceHuman={gigaHdxBalanceHuman} />

        <GigaHDXSupplyInfo />

        <GigaHDXDocLink />
      </Paper>

      <GigaHDXRepayModal
        open={repayModalOpen}
        onClose={() => setRepayModalOpen(false)}
      />

      <GigaHDXBorrowModal
        open={borrowModalOpen}
        onClose={() => setBorrowModalOpen(false)}
      />
    </>
  )
}

const ClaimableRewards = ({
  gigaHdxBalanceHuman,
}: {
  gigaHdxBalanceHuman: string
}) => {
  const { t } = useTranslation(["staking", "common"])
  const { native, getAssetWithFallback } = useAssets()
  const { account } = useAccount()
  const rpc = useRpcProvider()

  const ghdxMeta = getAssetWithFallback(HDX_ERC20_ASSET_ID)

  const { data: exchangeRate } = useGigaStakeExchangeRate()
  const { data: accountStake } = useQuery(
    gigaAccountStakesQuery(rpc, account?.address ?? ""),
  )
  const { data: claimableRewards } = useQuery(
    claimableVotingRewardsQuery(rpc, account?.address ?? ""),
  )

  const claimMutation = useClaimAndCompound()

  const stakedHdxHuman = Big(gigaHdxBalanceHuman)
    .times(exchangeRate?.toString() || "0")
    .toString()

  const principalHdxHuman = accountStake
    ? scaleHuman(accountStake.hdx, native.decimals)
    : "0"

  const accruedHdxBig = Big(stakedHdxHuman).minus(principalHdxHuman)

  const pendingHdxBig = claimableRewards
    ? Big(scaleHuman(claimableRewards.pendingHdx, native.decimals))
    : Big(0)
  const allocReadyHdxBig = claimableRewards
    ? Big(scaleHuman(claimableRewards.allocReadyHdx, native.decimals))
    : Big(0)

  const claimableTotalBig = pendingHdxBig.plus(allocReadyHdxBig)

  const claimableTotalHuman = claimableTotalBig.toString()
  const climableGigaHdxBig = exchangeRate
    ? claimableTotalBig.div(exchangeRate.toString())
    : undefined

  const hasClaimable = claimableTotalBig.gt(GIGAHDX_MIN_REWARDS_VISIBLE)
  const claimAndCompoundArgs = {
    allocReadyVotes: claimableRewards?.allocReadyVotes ?? [],
    accountAddress: account?.address ?? "",
    hasAccruedYield: accruedHdxBig.gt(GIGAHDX_MIN_REWARDS_VISIBLE),
    hasClaimableRewards: pendingHdxBig
      .plus(allocReadyHdxBig)
      .gt(GIGAHDX_MIN_REWARDS_VISIBLE),
  }

  return (
    <Box px={["l", "xl"]} pb={["m", "xl"]}>
      <SChartLegendContainer asChild>
        <Flex direction="column" gap="l" justify="space-between">
          {climableGigaHdxBig?.gt(GIGAHDX_MIN_REWARDS_VISIBLE) && (
            <>
              <Flex justify="space-between" align="center">
                <Amount
                  label={
                    <Text
                      fs={["p6", "p6", "p5"]}
                      lh={1}
                      color={getToken("text.high")}
                    >
                      {t("gigaStaking.claim.label")}
                    </Text>
                  }
                  value={
                    <Text
                      font="primary"
                      fs={["p3", "p1", "h7"]}
                      fw={500}
                      lh={1}
                      color={getToken("text.tint.primary")}
                    >
                      {t("common:currency", {
                        value: climableGigaHdxBig,
                        symbol: ghdxMeta.symbol,
                      })}
                    </Text>
                  }
                  displayValue={t("common:currency", {
                    value: claimableTotalHuman,
                    symbol: native.symbol,
                  })}
                />

                <Button
                  variant="secondary"
                  size="medium"
                  disabled={!hasClaimable || claimMutation.isPending}
                  onClick={() => claimMutation.mutate(claimAndCompoundArgs)}
                >
                  {t("gigaStaking.claim.cta")}
                </Button>
              </Flex>

              <Separator />
            </>
          )}

          <Text fs={["p5", "p5", "p4"]} lh="m" color={getToken("text.medium")}>
            {t("staking:gigaStaking.rewards.desc")}
          </Text>
        </Flex>
      </SChartLegendContainer>
    </Box>
  )
}

const LiquidationPrice = ({
  isLoading,
  liquidationPriceHollarPerHdx,
  bufferPct,
  symbol,
}: {
  isLoading: boolean
  liquidationPriceHollarPerHdx: Big | null
  /** How far HDX can fall before liquidation: `1 − 1/HF`. */
  bufferPct: number | null
  symbol: string
}) => {
  const { t } = useTranslation(["common", "staking"])

  return (
    <ValueStats
      size="small"
      label={t("staking:gigaStaking.position.liquidationPrice.label")}
      wrap={[false, false, false, true]}
      isLoading={isLoading}
      customValue={
        <Stack
          direction={["column", "column", "column", "row"]}
          align="end"
          gap="xs"
        >
          <Text
            font="primary"
            fw={500}
            fs={["p3", "p3", "h7"]}
            lh={1}
            color={getToken("text.high")}
          >
            {liquidationPriceHollarPerHdx
              ? t("currency", {
                  value: liquidationPriceHollarPerHdx
                    .round(18, Big.roundHalfUp)
                    .toFixed(),
                  symbol,
                })
              : "-"}
          </Text>
          {bufferPct !== null && (
            <Text fs="p6" lh={1} color={getToken("text.medium")}>
              (
              {t("staking:gigaStaking.position.liquidationPrice.spotDrop", {
                value: bufferPct,
              })}
              )
            </Text>
          )}
        </Stack>
      }
    />
  )
}

type LiquidationRisk = ReturnType<typeof getLiquidationRisk>

const LiquidationRiskAlert = ({
  liquidationRisk,
}: {
  liquidationRisk: LiquidationRisk
}) => {
  const { t } = useTranslation("staking")

  if (liquidationRisk.isSpotBelowLiquidation) {
    return (
      <Box px={["m", "xl"]} pb="l">
        <Alert
          variant="error"
          description={t(
            "gigaStaking.position.liquidationPrice.belowLiquidation",
          )}
        />
      </Box>
    )
  }

  const { isMarketBelowOracle, projectedHf, marketGapPct } = liquidationRisk
  if (!isMarketBelowOracle || !projectedHf) return null

  // Colour follows the figure shown, so "1.05" is never red.
  const shownHf = projectedHf.round(2, Big.roundDown)

  return (
    <Box px={["m", "xl"]} pb="l">
      <Alert
        variant={shownHf.lt(DANGER_PROJECTED_HF) ? "error" : "warning"}
        description={t(
          "gigaStaking.position.liquidationPrice.marketBelowOracle",
          {
            gap: marketGapPct,
            healthFactor: shownHf.toFixed(2),
          },
        )}
      />
    </Box>
  )
}
