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
import { HealthFactorNumber } from "@/modules/money-market/health-factor/HealthFactorNumber"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { HowItWorks } from "@/modules/strategies/looper/components/PairDetails/HowItWorks"
import { PairDetailsSection } from "@/modules/strategies/looper/components/PairDetails/PairDetailsSection"
import {
  PairOverview,
  type PairOverviewProps,
} from "@/modules/strategies/looper/components/PairDetails/PairOverview"
import { PairRiskIndicator } from "@/modules/strategies/looper/components/Shared/PairRiskIndicator"
import { LOOPER_FACTORY } from "@/modules/strategies/looper/config/pairs"
import { apyColor } from "@/modules/strategies/looper/utils/apy"
import {
  getCapRoom,
  getDeployHealthFactor,
  getMaxDeposit,
  getNetApy,
} from "@/modules/strategies/looper/utils/projection"
import {
  fallToRise,
  getLiquidationBuffer,
} from "@/modules/strategies/looper/utils/risk"
import {
  getShownLeverage,
  getTradeSide,
} from "@/modules/strategies/looper/utils/trade"

export const PairDetails: React.FC<PairOverviewProps> = ({
  row,
  data,
  collateralReserve,
  debtReserve,
}) => {
  const { t } = useTranslation(["looper", "strategies", "common"])
  const display = useResolveAssetDisplay()
  const { pair, risk } = row
  const isShort = getTradeSide(pair) === "short"

  const collateral = display(pair.collateralAssetId).symbol
  const debt = display(pair.debtAssetId).symbol
  const percent = (value: number) => t("common:percent", { value: value * 100 })
  const leverageLabel = (value: number) =>
    t("strategies:cards.looper.leverage", {
      value: getShownLeverage(pair, value),
    })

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
          ? t("pairDetails.noLimit")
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
        <PairOverview
          row={row}
          data={data}
          collateralReserve={collateralReserve}
          debtReserve={debtReserve}
        />
      </Paper>
      <ModalContentDivider />
      <PairDetailsSection title={t("pairDetails.howItWorks")}>
        <Stack gap="l">
          <HowItWorks
            collateralAssetId={pair.collateralAssetId}
            debtAssetId={pair.debtAssetId}
          />
          <Text fs="p5" color={getToken("text.medium")}>
            {t("pairDetails.howItWorksText", { collateral, debt })}
          </Text>
        </Stack>
      </PairDetailsSection>
      <ModalContentDivider />
      <PairDetailsSection title={t("pairDetails.capacity")}>
        <Summary
          mb="-base"
          separator={<ModalContentDivider />}
          rows={[
            {
              label: t("pairDetails.maxDeposit"),
              tooltip: t("pairDetails.maxDepositTooltip", {
                leverage: leverageLabel(maxLeverage),
              }),
              content: withUsd(maxDeposit, collateral, collateralPriceUsd),
            },
            {
              label: t("pairDetails.supplyRoom", { collateral }),
              content: withUsd(supplyRoom, collateral, collateralPriceUsd),
            },
            {
              label: t("pairDetails.borrowRoom", { debt }),
              content: withUsd(debtRoom, debt, debtPriceUsd),
            },
            ...(collateralReserve.isIsolated
              ? [
                  {
                    label: t("pairDetails.ceilingRoom"),
                    tooltip: t("pairDetails.ceilingRoomTooltip", {
                      collateral,
                    }),
                    content: (
                      <Amount
                        value={t("pairDetails.ofTotal", {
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
      <PairDetailsSection title={t("risk.column")}>
        <Summary
          mb="-base"
          separator={<ModalContentDivider />}
          rows={[
            {
              label: t("pairDetails.riskLevel"),
              content: (
                <PairRiskIndicator
                  risk={risk ?? null}
                  collateral={collateral}
                  debt={debt}
                  hf={data.maxLeverageHf}
                  isShort={isShort}
                  withLabel
                />
              ),
            },
            {
              label: isShort
                ? t("pairDetails.largestRise")
                : t("pairDetails.largestFall"),
              tooltip: isShort
                ? t("pairDetails.largestRiseTooltip", {
                    collateral,
                    debt,
                  })
                : t("pairDetails.largestFallTooltip", {
                    collateral,
                    debt,
                  }),
              content:
                !risk || risk.largestFall === null
                  ? t("common:notAvailable")
                  : percent(
                      isShort ? fallToRise(risk.largestFall) : risk.largestFall,
                    ),
            },
          ]}
        />
      </PairDetailsSection>

      {levels.length > 0 && (
        <>
          <ModalContentDivider />
          <PairDetailsSection title={t("pairDetails.byLeverage")}>
            <Grid columnTemplate="repeat(4, auto)" columnGap="m" rowGap="m">
              {[
                t("open.leverage"),
                t("open.netApy"),
                t("common:healthFactor"),
                t("pairDetails.toLiquidation"),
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
                      prefix: isShort ? "+" : "−",
                      value:
                        (isShort ? fallToRise(level.buffer) : level.buffer) *
                        100,
                    })}
                  </Text>
                </Fragment>
              ))}
            </Grid>
            <Flex align="center" gap="s" mt="l" color={getToken("text.medium")}>
              <Icon component={Repeat} size="s" />
              <Text fs="p6">{t("pairDetails.leverageNote")}</Text>
            </Flex>
          </PairDetailsSection>
        </>
      )}

      <ModalContentDivider />
      <PairDetailsSection title={t("pairDetails.parameters")}>
        <Summary
          mb="-base"
          separator={<ModalContentDivider />}
          rows={[
            ...(inEMode
              ? [
                  {
                    label: t("custom.eMode"),
                    tooltip: t("pairDetails.eModeTooltip"),
                    content: collateralReserve.eModeLabel,
                  },
                ]
              : []),
            {
              label: t("pairDetails.maxLtv"),
              tooltip: t("pairDetails.maxLtvTooltip", { collateral }),
              content: percent(data.ltv),
            },
            {
              label: t("pairDetails.liquidationThreshold"),
              tooltip: t("pairDetails.liquidationThresholdTooltip"),
              content: percent(lt),
            },
            {
              label: t("pairDetails.penalty"),
              tooltip: t("pairDetails.penaltyTooltip"),
              content: percent(
                Number(
                  inEMode
                    ? collateralReserve.eModeLiquidationBonus
                    : collateralReserve.liquidationBonus,
                ),
              ),
            },
            {
              label: t("strategies:cards.looper.maxLeverage"),
              content: leverageLabel(maxLeverage),
            },
            {
              label: t("pairDetails.minHf"),
              tooltip: t("pairDetails.minHfTooltip"),
              content: <HealthFactorNumber value={minHf.toString()} />,
            },
          ]}
        />
      </PairDetailsSection>

      <ModalContentDivider />
      <PairDetailsSection title={t("pairDetails.contracts")}>
        <Summary
          mb="-base"
          separator={<ModalContentDivider />}
          rows={[
            {
              label: t("pairDetails.aToken", { collateral }),
              content: (
                <AddressTag
                  address={pair.aCollateral}
                  linkType="contract"
                  fs="p5"
                />
              ),
            },
            {
              label: t("pairDetails.debtToken", { debt }),
              content: (
                <AddressTag
                  address={pair.variableDebt}
                  linkType="contract"
                  fs="p5"
                />
              ),
            },
            {
              label: t("pairDetails.factory"),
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
