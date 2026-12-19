import { Ellipsis, Eye, Trash } from "@galacticcouncil/ui/assets/icons"
import {
  AssetLabel,
  Button,
  Chip,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Flex,
  MenuItemIcon,
  MenuItemLabel,
  MenuSelectionItem,
  Skeleton,
  Text,
  Tooltip,
} from "@galacticcouncil/ui/components"
import { pxToRem } from "@galacticcouncil/ui/utils"
import { type ColumnDef, createColumnHelper } from "@tanstack/react-table"
import { useMemo } from "react"
import { useTranslation } from "react-i18next"

import { AssetLabelFullContainer } from "@/components/AssetLabelFull"
import { EModeAssets } from "@/modules/money-market/actions/EModeAssets"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { LoopGroupIcon } from "@/modules/strategies/multiply/components/LoopGroupIcon"
import { SMenuLabelText } from "@/modules/strategies/multiply/components/MenuLabelText.styled"
import { MultiplyAssetCell } from "@/modules/strategies/multiply/components/MultiplyAssetCell"
import { NetApyValue } from "@/modules/strategies/multiply/components/NetApyValue"
import { PairRiskIndicator } from "@/modules/strategies/multiply/components/PairRiskIndicator"
import {
  findLoopGroup,
  getOpenDebts,
  isCustomLoop,
  isNamedGroup,
  type MultiplyPair,
} from "@/modules/strategies/multiply/config/pairs"
import { useCustomLoopsStore } from "@/modules/strategies/multiply/hooks/useCustomLoops"
import { type MultiplyPairRow } from "@/modules/strategies/multiply/hooks/useMultiplyPairMetrics"
import { useMultiplyPositions } from "@/modules/strategies/multiply/hooks/useMultiplyPositions"
import {
  canRemoveLoop,
  type getGroupRisk,
} from "@/modules/strategies/multiply/utils/loops"
import {
  getShownLeverage,
  getTradeSide,
} from "@/modules/strategies/multiply/utils/trade"

/** A table row; Long and Short carry their group's risk, null while it loads. */
export type LoopTableRow = MultiplyPairRow & {
  groupRisk?: ReturnType<typeof getGroupRisk<MultiplyPair>> | null
}

const columnHelper = createColumnHelper<LoopTableRow>()

// a hidden column that keeps custom loops below the presets
export const GROUP_COLUMN_ID = "group"

export const groupColumn: ColumnDef<LoopTableRow> = {
  id: GROUP_COLUMN_ID,
  accessorFn: (row) => (isCustomLoop(row.pair) ? 1 : 0),
}

const RISK_RANK = { low: 0, medium: 1, high: 2 } as const

const riskRank = (level?: keyof typeof RISK_RANK) =>
  level ? RISK_RANK[level] : undefined

const shownMaxLeverage = ({ pair, data }: LoopTableRow) =>
  data ? getShownLeverage(pair, data.maxLeverage) : undefined

export const useMultiplyPairColumns = (
  onDeposit: (pair: MultiplyPair) => void,
  onDetails: (pair: MultiplyPair) => void,
) => {
  const { t } = useTranslation(["strategies", "common"])
  const display = useResolveAssetDisplay()
  const remove = useCustomLoopsStore((st) => st.remove)
  const { data: positions } = useMultiplyPositions()
  const positionSlugs = useMemo(
    () => positions?.map((p) => p.pair.slug) ?? [],
    [positions],
  )

  return useMemo(
    () =>
      [
        columnHelper.display({
          id: "collateral",
          enableSorting: false,
          header: t("multiply.details.loop"),
          cell: ({ row }) => {
            const { pair } = row.original
            const group = findLoopGroup(
              pair.collateralAssetId,
              pair.debtAssetId,
            )
            return isNamedGroup(group) ? (
              <AssetLabelFullContainer>
                <LoopGroupIcon name={group.name} />
                <AssetLabel symbol={t(`multiply.group.${group.name}`)} />
              </AssetLabelFullContainer>
            ) : (
              <MultiplyAssetCell id={pair.collateralAssetId} collapsed />
            )
          },
        }),
        columnHelper.display({
          id: "debt",
          enableSorting: false,
          header: t("multiply.details.debt"),
          cell: ({ row }) => {
            const { pair } = row.original
            const group = findLoopGroup(
              pair.collateralAssetId,
              pair.debtAssetId,
            )
            const debts = group ? getOpenDebts(group) : [pair.debtAssetId]
            return (
              <EModeAssets
                assets={debts.map(display)}
                max={4}
                size={debts.length >= 4 ? "small" : "medium"}
              />
            )
          },
        }),
        columnHelper.display({
          id: "type",
          enableSorting: false,
          header: t("common:type"),
          cell: ({ row }) => {
            // long and short trade a direction; the rest loop for yield
            const type = getTradeSide(row.original.pair)
              ? "directional"
              : "yield"
            return (
              <Chip
                variant={type === "yield" ? "cyan" : "purple"}
                rounded
                size="small"
              >
                {t(`multiply.type.${type}`)}
              </Chip>
            )
          },
        }),
        columnHelper.accessor(
          (row) =>
            riskRank(
              (row.groupRisk === undefined ? row.risk : row.groupRisk)?.level,
            ),
          {
            id: "risk",
            sortUndefined: "last",
            header: t("multiply.risk.column"),
            cell: ({ row }) => {
              const { pair, risk, data, groupRisk } = row.original
              if (!data)
                return row.original.isLoading ? (
                  <PairRiskIndicator risk={null} />
                ) : (
                  t("common:notAvailable")
                )
              const group = findLoopGroup(
                pair.collateralAssetId,
                pair.debtAssetId,
              )
              if (groupRisk !== undefined && isNamedGroup(group)) {
                if (!groupRisk) return <PairRiskIndicator risk={null} />
                return (
                  <PairRiskIndicator
                    risk={groupRisk}
                    group={group.name}
                    collateral={
                      display(groupRisk.worstPair.collateralAssetId).symbol
                    }
                    debt={display(groupRisk.worstPair.debtAssetId).symbol}
                    hf={groupRisk.hf}
                  />
                )
              }
              // with the reserves loaded, risk is null only while the price history loads
              if (!risk) return <PairRiskIndicator risk={null} />
              return (
                <PairRiskIndicator
                  risk={risk}
                  collateral={display(pair.collateralAssetId).symbol}
                  debt={display(pair.debtAssetId).symbol}
                  hf={data.maxLeverageHf}
                />
              )
            },
          },
        ),
        columnHelper.accessor((row) => row.data?.maxNetApy ?? undefined, {
          id: "maxApy",
          sortUndefined: "last",
          meta: { sx: { textAlign: "right" } },
          header: t("cards.multiply.maxApy"),
          cell: ({ row }) => {
            const { pair, data } = row.original
            const apy = data?.maxNetApy ?? null
            if (apy === null && row.original.isLoading)
              return <Skeleton width={pxToRem(48)} />
            if (
              apy === null ||
              !data ||
              data.supplyApy === null ||
              data.borrowApy === null
            )
              return (
                <Text fs="p4" fw={600}>
                  {t("common:notAvailable")}
                </Text>
              )
            return (
              <NetApyValue
                fs="p4"
                fw={600}
                leverage={data.maxLeverage}
                collateral={display(pair.collateralAssetId)}
                debt={display(pair.debtAssetId)}
                supplyApy={data.supplyApy}
                borrowApy={data.borrowApy}
                netApy={apy}
              />
            )
          },
        }),
        columnHelper.accessor(shownMaxLeverage, {
          id: "maxLeverage",
          sortUndefined: "last",
          meta: { sx: { textAlign: "right" } },
          header: t("cards.multiply.maxLeverageShort"),
          cell: ({ row }) => (
            <Text fs="p4" fw={500}>
              {row.original.data
                ? t("cards.multiply.leverage", {
                    value: shownMaxLeverage(row.original),
                  })
                : t("common:notAvailable")}
            </Text>
          ),
        }),
        columnHelper.display({
          id: "actions",
          enableSorting: false,
          header: "",
          meta: { sx: { textAlign: "right" } },
          cell: ({ row }) => {
            const { pair } = row.original
            const deposit = (
              <Button
                size="small"
                variant="tertiary"
                onClick={() => onDeposit(pair)}
              >
                {t("multiply.newPosition")}
              </Button>
            )
            const hasPosition = !canRemoveLoop(pair.slug, positionSlugs)
            const removeItem = (
              <DropdownMenuItem asChild disabled={hasPosition}>
                <MenuSelectionItem
                  variant="filterLink"
                  onClick={() =>
                    remove({
                      collateralAssetId: pair.collateralAssetId,
                      debtAssetId: pair.debtAssetId,
                    })
                  }
                >
                  <MenuItemIcon component={Trash} />
                  <MenuItemLabel>
                    <SMenuLabelText>
                      {t("multiply.custom.remove")}
                    </SMenuLabelText>
                  </MenuItemLabel>
                </MenuSelectionItem>
              </DropdownMenuItem>
            )
            return (
              <Flex
                justify="flex-end"
                gap="s"
                onClick={(e) => e.stopPropagation()}
              >
                {deposit}
                <DropdownMenu modal={false}>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="tertiary"
                      outline
                      size="small"
                      icon={Ellipsis}
                      aria-label={t("common:actions")}
                    />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" size="small">
                    <DropdownMenuItem asChild>
                      <MenuSelectionItem
                        variant="filterLink"
                        onClick={() => onDetails(pair)}
                      >
                        <MenuItemIcon component={Eye} />
                        <MenuItemLabel>
                          <SMenuLabelText>{t("common:details")}</SMenuLabelText>
                        </MenuItemLabel>
                      </MenuSelectionItem>
                    </DropdownMenuItem>
                    {isCustomLoop(pair) &&
                      (hasPosition ? (
                        <Tooltip
                          text={t("multiply.custom.removeDisabled")}
                          asChild
                        >
                          <div>{removeItem}</div>
                        </Tooltip>
                      ) : (
                        removeItem
                      ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </Flex>
            )
          },
        }),
      ] as ColumnDef<LoopTableRow>[],
    [t, display, positionSlugs, remove, onDeposit, onDetails],
  )
}
