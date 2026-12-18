import {
  Button,
  ButtonTransparent,
  Flex,
  Grid,
  Stack,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { createColumnHelper } from "@tanstack/react-table"
import { Pencil } from "lucide-react"
import { useMemo } from "react"
import { useTranslation } from "react-i18next"

import { PerpsCoinLogo } from "@/modules/perps/components/PerpsCoinLogo"
import { getPanelButtonProps } from "@/modules/perps/components/PerpsPanelCards"
import { PerpsPosition } from "@/modules/perps/PerpsPage.data"
import { getMarketPair } from "@/modules/perps/utils/pair"
import { signColor } from "@/modules/perps/utils/signColor"

const columnHelper = createColumnHelper<PerpsPosition>()

const alignEnd = { sx: { textAlign: "end", whiteSpace: "nowrap" } } as const

export type PerpsPositionActions = {
  onMarketSelect: (coin: string) => void
  onTpsl: (position: PerpsPosition) => void
  onClose: (position: PerpsPosition) => void
  onAdjustMargin: (position: PerpsPosition) => void
}

/** `isCompact` lays the cells out for the phone cards. */
export const usePerpsPositionsColumns = (
  { onMarketSelect, onTpsl, onClose, onAdjustMargin }: PerpsPositionActions,
  isCompact: boolean,
) => {
  const { t } = useTranslation(["perps", "common"])

  return useMemo(() => {
    const buttonProps = getPanelButtonProps(isCompact)
    const price = (value: number | null) =>
      value === null ? t("common:notAvailable") : t("common:number", { value })

    return [
      columnHelper.accessor("coin", {
        header: t("panel.positions.market"),
        enableSorting: false,
        cell: ({ row: { original } }) => (
          <ButtonTransparent
            sx={{
              gap: "base",
              justifyContent: "start",
              textAlign: "start",
              width: isCompact ? "100%" : undefined,
            }}
            onClick={() => onMarketSelect(original.coin)}
          >
            <PerpsCoinLogo coin={original.coin} size="medium" />
            <Stack>
              <Text fw={600} whiteSpace="nowrap">
                {t("pair", getMarketPair(original.coin))}
              </Text>
              <Text fs="p6" color={getToken("text.medium")} whiteSpace="nowrap">
                <span sx={{ color: signColor(original.isLong ? 1 : -1) }}>
                  {t(original.isLong ? "ticket.long" : "ticket.short")}
                </span>{" "}
                {t(
                  original.isIsolated
                    ? "panel.positions.leverage.isolated"
                    : "panel.positions.leverage.cross",
                  { value: original.leverage },
                )}
              </Text>
            </Stack>
          </ButtonTransparent>
        ),
      }),
      columnHelper.accessor("size", {
        header: t("panel.positions.size"),
        meta: alignEnd,
        cell: ({ row: { original } }) =>
          t("common:currency", {
            value: original.size,
            symbol: original.coin,
          }),
      }),
      columnHelper.accessor("value", {
        header: t("panel.positions.value"),
        meta: alignEnd,
        cell: ({ getValue }) => t("common:currency", { value: getValue() }),
      }),
      columnHelper.accessor("entryPx", {
        header: t("panel.positions.entry"),
        meta: alignEnd,
        enableSorting: false,
        cell: ({ getValue }) => price(getValue()),
      }),
      columnHelper.accessor("markPx", {
        header: t("panel.positions.mark"),
        meta: alignEnd,
        enableSorting: false,
        cell: ({ getValue }) => price(getValue()),
      }),
      columnHelper.accessor("pnl", {
        header: t("panel.positions.pnl"),
        meta: alignEnd,
        cell: ({ row: { original } }) => (
          <Stack color={signColor(original.pnl)}>
            <span>
              {t("common:currency", {
                value: original.pnl,
                signDisplay: "exceptZero",
              })}
            </span>
            <span>
              {t("common:percent", {
                value: original.roe,
                signDisplay: "exceptZero",
              })}
            </span>
          </Stack>
        ),
      }),
      // Undefined, not null, so positions without one sort last either way.
      columnHelper.accessor((position) => position.liquidationPx ?? undefined, {
        id: "liquidationPx",
        header: t("panel.positions.liqPrice"),
        meta: alignEnd,
        sortUndefined: "last",
        cell: ({ row: { original } }) => price(original.liquidationPx),
      }),
      columnHelper.accessor("margin", {
        header: t("panel.positions.margin"),
        meta: alignEnd,
        cell: ({ row: { original } }) => (
          <Flex align="center" justify={isCompact ? "start" : "end"} gap="xs">
            {t("common:currency", { value: original.margin })}
            {original.isIsolated && (
              <Button
                size="micro"
                variant="transparent"
                icon={Pencil}
                aria-label={t("panel.positions.margin.edit")}
                onClick={() => onAdjustMargin(original)}
              />
            )}
          </Flex>
        ),
      }),
      columnHelper.display({
        id: "actions",
        header: t("panel.positions.actions"),
        meta: alignEnd,
        cell: ({ row: { original } }) => (
          <Grid
            columns={isCompact ? 2 : "auto auto"}
            justify={isCompact ? undefined : "end"}
            gap="s"
          >
            <Button {...buttonProps} onClick={() => onTpsl(original)}>
              {original.tp || original.sl
                ? t("panel.positions.tpsl.value", {
                    tp: price(
                      original.tp ? Number(original.tp.triggerPx) : null,
                    ),
                    sl: price(
                      original.sl ? Number(original.sl.triggerPx) : null,
                    ),
                  })
                : t("panel.positions.tpsl")}
            </Button>
            <Button {...buttonProps} onClick={() => onClose(original)}>
              {t("panel.positions.close")}
            </Button>
          </Grid>
        ),
      }),
    ]
  }, [t, isCompact, onMarketSelect, onTpsl, onClose, onAdjustMargin])
}
