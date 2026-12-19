import { type ReserveSummary } from "@galacticcouncil/money-market/types"
import {
  Amount,
  Flex,
  Grid,
  Icon,
  ModalContentDivider,
  Paper,
  Separator,
  Stack,
  Summary,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { Repeat } from "lucide-react"
import { Fragment } from "react"
import { useTranslation } from "react-i18next"

import { AddressTag } from "@/components/AddressTag/AddressTag"
import { useResolveReserveApy } from "@/modules/money-market/apy/ReserveApyProvider"
import { HealthFactorNumber } from "@/modules/money-market/health-factor/HealthFactorNumber"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { HowItWorks } from "@/modules/strategies/looper/components/PairDetails/HowItWorks"
import { PairDetailsSection } from "@/modules/strategies/looper/components/PairDetails/PairDetailsSection"
import { PairRateCard } from "@/modules/strategies/looper/components/PairDetails/PairRateCard"
import { PairSide } from "@/modules/strategies/looper/components/PairDetails/PairSide"
import { PairRiskIndicator } from "@/modules/strategies/looper/components/Shared/PairRiskIndicator"
import { LOOPER_FACTORY } from "@/modules/strategies/looper/config/pairs"
import {
  type LooperPairMetrics,
  type LooperPairRow,
} from "@/modules/strategies/looper/hooks/useLooperPairMetrics"
import { apyColor } from "@/modules/strategies/looper/utils/apy"
import {
  getCapRoom,
  getDeployHealthFactor,
  getMaxDeposit,
  getNetApy,
} from "@/modules/strategies/looper/utils/projection"
import { getLiquidationBuffer } from "@/modules/strategies/looper/utils/risk"
import { getShownLeverage } from "@/modules/strategies/looper/utils/trade"

type PairDetailsProps = {
  row: LooperPairRow
  data: LooperPairMetrics
  collateralReserve: ReserveSummary
  debtReserve: ReserveSummary
}

export const PairDetails: React.FC<PairDetailsProps> = ({
  row,
  data,
  collateralReserve,
  debtReserve,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const display = useResolveAssetDisplay()
  const resolveApy = useResolveReserveApy()
  const { pair, risk } = row

  const collateral = display(pair.collateralAssetId).symbol
  const debt = display(pair.debtAssetId).symbol
  const percent = (value: number) => t("common:percent", { value: value * 100 })
  const leverageLabel = (value: number) =>
    t("cards.looper.leverage", { value: getShownLeverage(pair, value) })

  const { lt, minHf, maxLeverage, supplyApy, borrowApy } = data
  const collateralPriceUsd = Number(collateralReserve.priceInUsd)
  const debtPriceUsd = Number(debtReserve.priceInUsd)
  const inEMode =
    pair.eMode !== 0 && collateralReserve.eModeCategoryId === pair.eMode

  const levels = [...new Set([2, 3, maxLeverage])]
    .filter((l) => l > 1 && l <= maxLeverage)
    .map((leverage) => {
      const hf = getDeployHealthFactor(lt, minHf, leverage)
      return {
        leverage,
        hf,
        netApy:
          supplyApy !== null && borrowApy !== null
            ? getNetApy(leverage, supplyApy, borrowApy)
            : null,
        buffer: getLiquidationBuffer(hf),
      }
    })

  const debtRooms = [
    getCapRoom(debtReserve.borrowCap, debtReserve.totalDebt),
    Number(data.availableLiquidity),
  ].filter((r) => r !== null)
  const debtRoom = debtRooms.length ? Math.min(...debtRooms) : null
  const supplyRoom = getCapRoom(
    collateralReserve.supplyCap,
    collateralReserve.totalLiquidity,
  )
  const maxDeposit =
    maxLeverage > 1
      ? getMaxDeposit({
          leverage: maxLeverage,
          collateralPriceUsd,
          debtPriceUsd,
          supplyRoom,
          debtRoom,
          ceilingRoomUsd: collateralReserve.isIsolated
            ? Number(collateralReserve.availableDebtCeilingUsd)
            : null,
        })
      : null

  const compact = (value: number | string, symbol?: string) =>
    t("common:currency.compact", { value, symbol })
  const withUsd = (value: number | null, symbol: string, priceUsd: number) => (
    <Amount
      value={
        value === null
          ? t("looper.pairDetails.noLimit")
          : compact(Math.max(0, value), symbol)
      }
      displayValue={
        value === null ? undefined : compact(Math.max(0, value) * priceUsd)
      }
      sx={{ textAlign: "right" }}
    />
  )

  return (
    <Stack gap="xl">
      <Paper bg="mid" variant="plain" shadow={false}>
        <Flex align="center" justify="space-between" gap="m" wrap p="l">
          <Flex align="center" gap="l" wrap>
            <PairSide
              assetId={pair.collateralAssetId}
              label={t("looper.pairDetails.collateralLabel", {
                symbol: collateral,
              })}
            />
            <PairSide
              assetId={pair.debtAssetId}
              label={t("looper.pairDetails.debtLabel", { symbol: debt })}
            />
          </Flex>
          <PairRiskIndicator
            risk={risk ?? null}
            collateral={collateral}
            debt={debt}
            hf={data.maxLeverageHf}
            withLabel
          />
        </Flex>
        <Separator />
        <Grid columnTemplate={["1fr", "1fr auto 1fr"]}>
          <PairRateCard
            assetId={pair.collateralAssetId}
            rate={row.supplyRate ?? resolveApy(collateralReserve).supply}
            side="supply"
            fallback={supplyApy}
          />
          <Separator orientation={["horizontal", "vertical"]} />
          <PairRateCard
            assetId={pair.debtAssetId}
            rate={resolveApy(debtReserve).borrow}
            side="borrow"
            fallback={borrowApy}
          />
        </Grid>
      </Paper>
      <ModalContentDivider />
      <PairDetailsSection title={t("looper.pairDetails.howItWorks")}>
        <Stack gap="l">
          <HowItWorks
            collateralAssetId={pair.collateralAssetId}
            debtAssetId={pair.debtAssetId}
          />
          <Text fs="p5" color={getToken("text.medium")}>
            {t("looper.pairDetails.howItWorksText", { collateral, debt })}
          </Text>
        </Stack>
      </PairDetailsSection>
      <ModalContentDivider />
      <PairDetailsSection title={t("looper.pairDetails.capacity")}>
        <Summary
          mb="-base"
          separator={<ModalContentDivider />}
          rows={[
            {
              label: t("looper.pairDetails.maxDeposit"),
              tooltip: t("looper.pairDetails.maxDepositTooltip", {
                leverage: leverageLabel(maxLeverage),
              }),
              content: withUsd(maxDeposit, collateral, collateralPriceUsd),
            },
            {
              label: t("looper.pairDetails.supplyRoom", { collateral }),
              content: withUsd(supplyRoom, collateral, collateralPriceUsd),
            },
            {
              label: t("looper.pairDetails.borrowRoom", { debt }),
              content: withUsd(debtRoom, debt, debtPriceUsd),
            },
            ...(collateralReserve.isIsolated
              ? [
                  {
                    label: t("looper.pairDetails.ceilingRoom"),
                    tooltip: t("looper.pairDetails.ceilingRoomTooltip", {
                      collateral,
                    }),
                    content: (
                      <Amount
                        value={t("looper.pairDetails.ofTotal", {
                          value: compact(
                            collateralReserve.availableDebtCeilingUsd,
                          ),
                          total: compact(collateralReserve.debtCeilingUsd),
                        })}
                        sx={{ textAlign: "right" }}
                      />
                    ),
                  },
                ]
              : []),
          ]}
        />
      </PairDetailsSection>
      <ModalContentDivider />
      <PairDetailsSection title={t("looper.risk.column")}>
        <Summary
          mb="-base"
          separator={<ModalContentDivider />}
          rows={[
            {
              label: t("looper.pairDetails.riskLevel"),
              content: (
                <PairRiskIndicator
                  risk={risk ?? null}
                  collateral={collateral}
                  debt={debt}
                  hf={data.maxLeverageHf}
                  withLabel
                />
              ),
            },
            {
              label: t("looper.pairDetails.largestFall"),
              tooltip: t("looper.pairDetails.largestFallTooltip", {
                collateral,
                debt,
              }),
              content:
                !risk || risk.largestFall === null
                  ? t("common:notAvailable")
                  : percent(risk.largestFall),
            },
          ]}
        />
      </PairDetailsSection>

      {levels.length > 0 && (
        <>
          <ModalContentDivider />
          <PairDetailsSection title={t("looper.pairDetails.byLeverage")}>
            <Grid columnTemplate="repeat(4, auto)" columnGap="m" rowGap="m">
              {[
                t("looper.open.leverage"),
                t("looper.open.netApy"),
                t("common:healthFactor"),
                t("looper.pairDetails.toLiquidation"),
              ].map((label, i) => (
                <Text
                  key={label}
                  fs="p6"
                  color={getToken("text.medium")}
                  align={i ? "end" : "start"}
                >
                  {label}
                </Text>
              ))}
              {levels.map((level) => (
                <Fragment key={level.leverage}>
                  <Separator sx={{ gridColumn: "1 / -1" }} />
                  <Text fs="p5" fontVariantNumeric="tabular-nums" fw={600}>
                    {leverageLabel(level.leverage)}
                  </Text>
                  <Text
                    fs="p5"
                    fontVariantNumeric="tabular-nums"
                    fw={600}
                    align="end"
                    color={apyColor(level.netApy)}
                  >
                    {level.netApy === null
                      ? t("common:notAvailable")
                      : percent(level.netApy)}
                  </Text>
                  <Text
                    fs="p5"
                    fontVariantNumeric="tabular-nums"
                    fw={600}
                    align="end"
                  >
                    <HealthFactorNumber value={level.hf.toString()} />
                  </Text>
                  <Text
                    fs="p5"
                    fontVariantNumeric="tabular-nums"
                    fw={600}
                    align="end"
                  >
                    {t("common:percent", {
                      prefix: "−",
                      value: level.buffer * 100,
                    })}
                  </Text>
                </Fragment>
              ))}
            </Grid>
            <Flex align="center" gap="s" mt="l" color={getToken("text.medium")}>
              <Icon component={Repeat} size="s" />
              <Text fs="p6">{t("looper.pairDetails.leverageNote")}</Text>
            </Flex>
          </PairDetailsSection>
        </>
      )}

      <ModalContentDivider />
      <PairDetailsSection title={t("looper.pairDetails.parameters")}>
        <Summary
          mb="-base"
          separator={<ModalContentDivider />}
          rows={[
            ...(inEMode
              ? [
                  {
                    label: t("looper.custom.eMode"),
                    tooltip: t("looper.pairDetails.eModeTooltip"),
                    content: collateralReserve.eModeLabel,
                  },
                ]
              : []),
            {
              label: t("looper.pairDetails.maxLtv"),
              tooltip: t("looper.pairDetails.maxLtvTooltip", { collateral }),
              content: percent(data.ltv),
            },
            {
              label: t("looper.pairDetails.liquidationThreshold"),
              tooltip: t("looper.pairDetails.liquidationThresholdTooltip"),
              content: percent(lt),
            },
            {
              label: t("looper.pairDetails.penalty"),
              tooltip: t("looper.pairDetails.penaltyTooltip"),
              content: percent(
                Number(
                  inEMode
                    ? collateralReserve.eModeLiquidationBonus
                    : collateralReserve.liquidationBonus,
                ),
              ),
            },
            {
              label: t("cards.looper.maxLeverage"),
              content: leverageLabel(maxLeverage),
            },
            {
              label: t("looper.pairDetails.minHf"),
              tooltip: t("looper.pairDetails.minHfTooltip"),
              content: <HealthFactorNumber value={minHf.toString()} />,
            },
          ]}
        />
      </PairDetailsSection>

      <ModalContentDivider />
      <PairDetailsSection title={t("looper.pairDetails.contracts")}>
        <Summary
          mb="-base"
          separator={<ModalContentDivider />}
          rows={[
            {
              label: t("looper.pairDetails.aToken", { collateral }),
              content: (
                <AddressTag
                  address={pair.aCollateral}
                  linkType="contract"
                  fs="p5"
                />
              ),
            },
            {
              label: t("looper.pairDetails.debtToken", { debt }),
              content: (
                <AddressTag
                  address={pair.variableDebt}
                  linkType="contract"
                  fs="p5"
                />
              ),
            },
            {
              label: t("looper.pairDetails.factory"),
              content: (
                <AddressTag
                  address={LOOPER_FACTORY}
                  linkType="contract"
                  fs="p5"
                />
              ),
            },
          ]}
        />
      </PairDetailsSection>
    </Stack>
  )
}
