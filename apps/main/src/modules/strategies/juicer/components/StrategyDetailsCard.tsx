import {
  Box,
  Card,
  CardBody,
  CardHeader,
  CardTable,
  CardTitle,
  DataTable,
  Separator,
  TableContainer,
  ValueStats,
  ValueStatsGroup,
} from "@galacticcouncil/ui/components"
import { FC, useState } from "react"
import { useTranslation } from "react-i18next"
import { useMeasure } from "react-use"

import { DepositModal } from "@/modules/strategies/juicer/components/DepositModal"
import { useStrategyVaultColumns } from "@/modules/strategies/juicer/components/StrategyVaults.columns"
import { type JuicerVaultConfig } from "@/modules/strategies/juicer/config/vaults"
import { useJuicerVaults } from "@/modules/strategies/juicer/hooks/useJuicerVaults"

const MIN_TABLE_WIDTH = 840

export const StrategyDetailsCard: FC = () => {
  const { t } = useTranslation(["juicer", "common"])
  const [measure, { width }] = useMeasure<HTMLElement>()
  const { vaults, totalTvlUsd, isLoading } = useJuicerVaults({
    withHistory: true,
  })
  const [depositVault, setDepositVault] = useState<JuicerVaultConfig | null>(
    null,
  )

  const columns = useStrategyVaultColumns(setDepositVault)

  return (
    <Card
      ref={(element: HTMLElement | null) => {
        if (element) measure(element)
      }}
    >
      <CardHeader>
        <CardTitle>{t("strategy.title")}</CardTitle>
      </CardHeader>
      <CardBody>
        <ValueStatsGroup>
          <ValueStats
            wrap
            size="medium"
            label={t("strategy.totalTvl")}
            value={t("common:currency.compact", { value: totalTvlUsd })}
            isLoading={isLoading}
          />
          <ValueStats
            wrap
            size="medium"
            label={t("strategy.riskProfile")}
            value={t("strategy.risk.low")}
          />
        </ValueStatsGroup>
      </CardBody>
      <Separator />
      {width < MIN_TABLE_WIDTH ? (
        <Box p="m" asChild>
          <CardTable
            data={vaults}
            columns={columns}
            isLoading={isLoading}
            statsColumns={2}
          />
        </Box>
      ) : (
        <TableContainer borderRadius="xl">
          <DataTable data={vaults} columns={columns} size="small" />
        </TableContainer>
      )}

      <DepositModal
        vault={depositVault}
        onClose={() => setDepositVault(null)}
      />
    </Card>
  )
}
