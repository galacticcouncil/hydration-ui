import { Flex, Text } from "@galacticcouncil/ui/components"
import { createColumnHelper } from "@tanstack/react-table"
import { useMemo } from "react"
import { useTranslation } from "react-i18next"

import { PerpsCoinLogo } from "@/modules/perps/components/PerpsCoinLogo"
import { PerpsBalance } from "@/modules/perps/PerpsPage.data"

const columnHelper = createColumnHelper<PerpsBalance>()

const alignEnd = { sx: { textAlign: "end" } } as const

export const usePerpsBalancesColumns = () => {
  const { t } = useTranslation(["perps", "common"])

  return useMemo(
    () => [
      columnHelper.accessor("coin", {
        header: t("panel.balances.asset"),
        cell: ({ row: { original } }) => (
          <Flex align="center" gap="s">
            {/* Hyperliquid has no spot icon for USDC, only the perps one. */}
            <PerpsCoinLogo
              coin={original.coin}
              isSpot={original.coin !== "USDC"}
              size="small"
            />
            <Text fw={500}>
              {original.isPerps ? t("panel.balances.usdcPerps") : original.coin}
            </Text>
          </Flex>
        ),
      }),
      columnHelper.accessor("total", {
        header: t("panel.balances.total"),
        meta: alignEnd,
        cell: ({ getValue }) => t("common:number", { value: getValue() }),
      }),
      columnHelper.accessor("available", {
        header: t("panel.balances.available"),
        meta: alignEnd,
        cell: ({ getValue }) => t("common:number", { value: getValue() }),
      }),
      columnHelper.accessor("value", {
        header: t("panel.balances.value"),
        meta: alignEnd,
        cell: ({ getValue }) => t("common:currency", { value: getValue() }),
      }),
    ],
    [t],
  )
}
