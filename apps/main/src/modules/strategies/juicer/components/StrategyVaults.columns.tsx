import {
  Amount,
  AssetLabel,
  Button,
  Flex,
  ProgressBar,
  Stack,
  Text,
  Tooltip,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { createColumnHelper } from "@tanstack/react-table"
import Big from "big.js"
import { useMemo } from "react"
import { useTranslation } from "react-i18next"

import { AssetLabelFullContainer } from "@/components/AssetLabelFull"
import { AssetLogo } from "@/components/AssetLogo"
import { type JuicerVaultConfig } from "@/modules/strategies/juicer/config/vaults"
import {
  isNearlyFull,
  type JuicerVaultMarket,
  vaultDepositState,
} from "@/modules/strategies/juicer/hooks/useJuicerVaults"

const columnHelper = createColumnHelper<JuicerVaultMarket>()

/** collateral amounts shown to the user, converted to the display asset */
const toDisplay = (market: JuicerVaultMarket, value: number | string) =>
  Big(value)
    .times(market.baseRate || 1)
    .toString()

export const useStrategyVaultColumns = (
  onDeposit: (vault: JuicerVaultConfig) => void,
) => {
  const { t } = useTranslation(["juicer", "common"])

  return useMemo(() => {
    const assetColumn = columnHelper.display({
      id: "asset",
      header: t("strategy.col.asset"),
      cell: ({ row }) => {
        const { displayAsset } = row.original
        return (
          <AssetLabelFullContainer>
            <AssetLogo id={displayAsset.id} />
            <AssetLabel symbol={displayAsset.symbol} />
          </AssetLabelFullContainer>
        )
      },
    })

    const tvlColumn = columnHelper.display({
      id: "tvl",
      header: t("strategy.col.tvl"),
      cell: ({ row }) => {
        const { displayAsset, stats, tvlUsd } = row.original
        return (
          <Amount
            value={t("common:currency", {
              value: toDisplay(row.original, stats?.tvl ?? 0),
              symbol: displayAsset.symbol,
            })}
            displayValue={t("common:currency.compact", { value: tvlUsd })}
          />
        )
      },
    })

    const apyColumn = columnHelper.display({
      id: "netApy",
      header: t("strategy.col.netApy"),
      cell: ({ row }) => {
        const { runRateApy, targetApy, aprWithWeeklyPrime, accrualPaused } =
          row.original
        if (accrualPaused)
          return <Text fs="p5">{t("positions.accrualPaused")}</Text>

        return (
          <Stack gap="xs">
            <Flex gap="xs" align="center">
              <Text
                fs="p4"
                fw={600}
                color={getToken(
                  runRateApy === null || runRateApy <= 0
                    ? "text.high"
                    : "accents.success.emphasis",
                )}
              >
                {runRateApy === null
                  ? "—"
                  : t("common:percent", { value: runRateApy })}
              </Text>
              <Tooltip
                text={
                  <Stack gap="base">
                    {(
                      t("strategy.apyEstimate", {
                        returnObjects: true,
                      }) as string[]
                    ).map((line) => (
                      <Text key={line} fw={500} fs="p5">
                        {line}
                      </Text>
                    ))}
                    {aprWithWeeklyPrime !== null && (
                      <Text fs="p5" fw={600}>
                        {t("strategy.aprWithWeeklyPrime", {
                          value: aprWithWeeklyPrime,
                        })}
                      </Text>
                    )}
                  </Stack>
                }
              />
            </Flex>
            {targetApy !== null && (
              <Text fs="p6" color={getToken("text.medium")}>
                {t("strategy.targetApy", { value: targetApy })}
              </Text>
            )}
          </Stack>
        )
      },
    })

    const capacityColumn = columnHelper.display({
      id: "remainingCapacity",
      header: t("strategy.remainingCapacity"),
      cell: ({ row }) => {
        const { displayAsset, stats } = row.original
        if (!stats || stats.cap <= 0) return null
        // dust left under the cap reads as full, not as a long decimal
        if (isNearlyFull(stats.remaining, stats.cap))
          return (
            // the warning alert's colour: a state to notice, not a figure
            <Text
              fs={["p5", null, "p6"]}
              fw={500}
              color={getToken("accents.alertAlt.primary")}
            >
              {t("strategy.full")}
            </Text>
          )
        return (
          <Stack gap="xs" width="100%" minWidth="3xl">
            <Flex justify="space-between" gap="s">
              <Text
                fs={["p5", null, "p6"]}
                fw={500}
                color={getToken("text.high")}
              >
                {t("common:currency", {
                  value: toDisplay(row.original, stats.remaining),
                  symbol: displayAsset.symbol,
                })}
              </Text>
              <Text
                fs="p6"
                fw={600}
                color={getToken("text.tint.quart")}
                display={["none", null, "block"]}
              >
                {/* the bar shows what is left, so the figure says so too */}
                {t("strategy.capacityLeft", {
                  pct: t("common:percent", { value: stats.remainingPct }),
                })}
              </Text>
            </Flex>
            <ProgressBar
              value={stats.remainingPct}
              size="small"
              hideLabel
              sx={{ display: ["none", null, "block"] }}
            />
          </Stack>
        )
      },
    })

    const deploymentColumn = columnHelper.display({
      id: "pendingDeployment",
      header: () => (
        <Flex gap="xs" align="center">
          {t("strategy.pendingDeployment")}
          <Tooltip
            text={
              <Stack gap="base">
                {(
                  t("strategy.deploymentDescription", {
                    returnObjects: true,
                  }) as string[]
                ).map((line) => (
                  <Text key={line} fw={500} fs="p5">
                    {line}
                  </Text>
                ))}
              </Stack>
            }
          />
        </Flex>
      ),
      cell: ({ row }) => {
        const { displayAsset, stats } = row.original
        const pendingDeployment = stats?.pendingDeployment
        return (
          <Amount
            value={
              typeof pendingDeployment === "string"
                ? t("common:currency", {
                    value: toDisplay(row.original, pendingDeployment),
                    symbol: displayAsset.symbol,
                  })
                : "—"
            }
          />
        )
      },
    })

    const actionsColumn = columnHelper.display({
      id: "actions",
      meta: { sx: { textAlign: "right" } },
      cell: ({ row }) => {
        const { vault, stats } = row.original
        const state = vaultDepositState(stats)
        // a closed vault says why in the warning colour instead of a dead button
        if (state !== "open")
          return (
            <Text
              fs={["p5", null, "p6"]}
              fw={500}
              align="right"
              color={getToken(
                state === "unavailable"
                  ? "text.low"
                  : "accents.alertAlt.primary",
              )}
            >
              {state === "unavailable"
                ? t("deposit.cta.unavailable")
                : state === "paused"
                  ? t("deposit.cta.paused")
                  : t("deposit.cta.full")}
            </Text>
          )
        return (
          <Flex justify="flex-end">
            <Button
              size="small"
              onClick={() => onDeposit(vault)}
              variant="secondary"
            >
              {t("strategy.action.deposit")}
            </Button>
          </Flex>
        )
      },
    })

    return [
      assetColumn,
      tvlColumn,
      apyColumn,
      deploymentColumn,
      capacityColumn,
      actionsColumn,
    ]
  }, [t, onDeposit])
}
