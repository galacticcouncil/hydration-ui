import { Amount, Flex, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { type ColumnDef, createColumnHelper } from "@tanstack/react-table"
import { type ReactNode, useMemo } from "react"
import { useTranslation } from "react-i18next"

import { AssetLogo } from "@/components/AssetLogo"

type PositionAmount = {
  readonly value: string
  readonly displayValue: string
}

export type LiquidityPositionRow = {
  readonly name: ReactNode
  readonly initial?: PositionAmount
  readonly current: PositionAmount
  readonly farms?: {
    readonly rewardAssetIds: string[]
    readonly aprs: string[]
  }
  readonly actions: ReactNode
}

export enum LiquidityPositionsColumnId {
  Name = "name",
  Initial = "initial",
  Current = "current",
  Farms = "farms",
  Actions = "actions",
}

const columnHelper = createColumnHelper<LiquidityPositionRow>()

/** Stable between renders: rebuilt columns remount the cells and close an open actions menu. */
export const useLiquidityPositionsColumns = () => {
  const { t } = useTranslation("common")

  return useMemo(
    () =>
      [
        columnHelper.display({
          id: LiquidityPositionsColumnId.Name,
          header: t("position"),
          cell: ({ row }) => row.original.name,
        }),
        columnHelper.display({
          id: LiquidityPositionsColumnId.Initial,
          header: t("initialValue"),
          cell: ({ row }) =>
            row.original.initial && <Amount {...row.original.initial} />,
        }),
        columnHelper.display({
          id: LiquidityPositionsColumnId.Current,
          header: t("currentValue"),
          cell: ({ row }) => <Amount {...row.original.current} />,
        }),
        columnHelper.display({
          id: LiquidityPositionsColumnId.Farms,
          header: t("apr"),
          cell: ({
            row: {
              original: { farms },
            },
          }) =>
            !!farms?.rewardAssetIds.length && (
              <Flex align="center" gap="s">
                <AssetLogo id={farms.rewardAssetIds} />
                <Text fs="p6" color={getToken("text.tint.secondary")}>
                  {farms.aprs
                    .map((apr) => t("percent", { value: apr }))
                    .join(" + ")}
                </Text>
              </Flex>
            ),
        }),
        columnHelper.display({
          id: LiquidityPositionsColumnId.Actions,
          header: t("actions"),
          meta: { sx: { textAlign: "right" } },
          cell: ({ row }) => (
            <Flex justify="flex-end">{row.original.actions}</Flex>
          ),
        }),
      ] as ColumnDef<LiquidityPositionRow>[],
    [t],
  )
}
