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
  Stack,
  Text,
  Tooltip,
} from "@galacticcouncil/ui/components"
import { getToken, pxToRem } from "@galacticcouncil/ui/utils"
import { useStableArray } from "@galacticcouncil/utils"
import { type ColumnDef, createColumnHelper } from "@tanstack/react-table"
import { useMemo } from "react"
import { useTranslation } from "react-i18next"

import { AssetLabelFullContainer } from "@/components/AssetLabelFull"
import { AssetLogoStack } from "@/components/AssetLogoStack"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { LooperAssetCell } from "@/modules/strategies/looper/components/AvailableLoops/LooperAssetCell"
import { LoopGroupIcon } from "@/modules/strategies/looper/components/Shared/LoopGroupIcon"
import { SMenuLabelText } from "@/modules/strategies/looper/components/Shared/MenuLabelText.styled"
import { NetApyValue } from "@/modules/strategies/looper/components/Shared/NetApyValue"
import { PairRiskIndicator } from "@/modules/strategies/looper/components/Shared/PairRiskIndicator"
import {
  findLoopGroup,
  getOpenDebts,
  isCustomLoop,
  isNamedGroup,
  type LooperPair,
} from "@/modules/strategies/looper/config/pairs"
import { useCustomLoopsStore } from "@/modules/strategies/looper/hooks/useCustomLoops"
import { type LooperPairRow } from "@/modules/strategies/looper/hooks/useLooperPairMetrics"
import { useLooperPositions } from "@/modules/strategies/looper/hooks/useLooperPositions"
import {
  canRemoveLoop,
  type getGroupRisk,
} from "@/modules/strategies/looper/utils/loops"
import {
  getShownLeverage,
  getTradeSide,
} from "@/modules/strategies/looper/utils/trade"

export type LoopTableRow = LooperPairRow & {
  groupRisk?: ReturnType<typeof getGroupRisk<LooperPair>> | null
  /** A group row's best-APY loop, whose rates its APY shows. */
  apyPair?: LooperPair | null
}

const columnHelper = createColumnHelper<LoopTableRow>()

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

export const useLooperPairColumns = (
  onDeposit: (pair: LooperPair) => void,
  onDetails: (pair: LooperPair) => void,
) => {
  const { t } = useTranslation(["strategies", "common"])
  const display = useResolveAssetDisplay()
  const remove = useCustomLoopsStore((st) => st.remove)
  const { data: positions } = useLooperPositions()
  const positionSlugs = useStableArray(positions.map((p) => p.pair.slug))

  return useMemo(
    () =>
      [
        columnHelper.display({
          id: "collateral",
          enableSorting: false,
          header: t("looper.details.loop"),
          cell: ({ row }) => {
            const { pair } = row.original
            const group = findLoopGroup(
              pair.collateralAssetId,
              pair.debtAssetId,
            )
            return isNamedGroup(group) ? (
              <AssetLabelFullContainer>
                <LoopGroupIcon name={group.name} />
                <AssetLabel symbol={t(`looper.group.${group.name}`)} />
              </AssetLabelFullContainer>
            ) : (
              <LooperAssetCell id={pair.collateralAssetId} collapsed />
            )
          },
        }),
        columnHelper.display({
          id: "debt",
          enableSorting: false,
          header: t("looper.details.debt"),
          cell: ({ row }) => {
            const { pair } = row.original
            const group = findLoopGroup(
              pair.collateralAssetId,
              pair.debtAssetId,
            )
            const debts = group ? getOpenDebts(group) : [pair.debtAssetId]
            return (
              <AssetLogoStack
                assets={debts.map(display)}
                max={5}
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
            const type = getTradeSide(row.original.pair)
              ? "directional"
              : "yield"
            return (
              <Chip
                variant={type === "yield" ? "cyan" : "purple"}
                rounded
                size="small"
              >
                {t(`looper.type.${type}`)}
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
            header: t("looper.risk.columnAtMax"),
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
          header: t("cards.looper.maxApy"),
          cell: ({ row }) => {
            const { data } = row.original
            const pair = row.original.apyPair ?? row.original.pair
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
              <Stack align="flex-end">
                <NetApyValue
                  fs="p4"
                  fw={600}
                  leverage={data.maxNetApyLeverage}
                  collateral={display(pair.collateralAssetId)}
                  debt={display(pair.debtAssetId)}
                  supplyApy={data.supplyApy}
                  borrowApy={data.borrowApy}
                  netApy={apy}
                />
                <Text fs="p6" color={getToken("text.low")}>
                  {t("cards.looper.atLeverage", {
                    value: getShownLeverage(pair, data.maxNetApyLeverage),
                  })}
                </Text>
              </Stack>
            )
          },
        }),
        columnHelper.accessor(shownMaxLeverage, {
          id: "maxLeverage",
          sortUndefined: "last",
          meta: { sx: { textAlign: "right" } },
          header: t("cards.looper.maxLeverageShort"),
          cell: ({ row }) => (
            <Text fs="p4" fw={500}>
              {row.original.data
                ? t("cards.looper.leverage", {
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
                {t("looper.newPosition")}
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
                    <SMenuLabelText>{t("looper.custom.remove")}</SMenuLabelText>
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
                          text={t("looper.custom.removeDisabled")}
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
