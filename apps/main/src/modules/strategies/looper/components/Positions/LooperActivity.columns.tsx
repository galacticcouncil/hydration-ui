import { Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { createColumnHelper } from "@tanstack/react-table"
import { useMemo } from "react"
import { useTranslation } from "react-i18next"

import {
  LooperActivityDescription,
  type LooperActivityDescriptionProps,
} from "@/modules/strategies/looper/components/Positions/LooperActivityDescription"
import { type PositionActivityRow } from "@/modules/strategies/looper/hooks/usePositionPnlHistory"
import { type ActivityRowType } from "@/modules/strategies/looper/utils/activity"

const typeKeys = {
  Opened: "opened",
  Added: "added",
  "Re-opened": "reopened",
  Withdrawn: "withdrawn",
  Closed: "closed",
  Paused: "paused",
  Cancelled: "cancelled",
  Resumed: "resumed",
  Liquidated: "liquidated",
  PrimeClaimed: "primeClaimed",
} as const satisfies Record<ActivityRowType, string>

const columnHelper = createColumnHelper<PositionActivityRow>()

export const useLooperActivityColumns = ({
  position,
  collateral,
  debt,
}: LooperActivityDescriptionProps["row"]) => {
  const { t } = useTranslation(["strategies", "common"])

  return useMemo(
    () => [
      columnHelper.display({
        id: "type",
        header: t("common:type"),
        meta: { sx: { width: ["auto", "30%"], py: "m" } },
        cell: ({ row: { original } }) => (
          <>
            <Text fs="p3" whiteSpace="nowrap" color={getToken("text.high")}>
              {t(`looper.activity.type.${typeKeys[original.type]}`)}
            </Text>
            <Text fs="p5" whiteSpace="nowrap" color={getToken("text.medium")}>
              {t("common:date.time", {
                value: new Date(original.time * 1000),
              })}
            </Text>
          </>
        ),
      }),
      columnHelper.display({
        id: "description",
        header: t("common:description"),
        meta: { sx: { textAlign: ["right", "left"], py: "m" } },
        cell: ({ row: { original } }) => (
          <LooperActivityDescription
            activity={original}
            row={{ position, collateral, debt }}
          />
        ),
      }),
    ],
    [t, position, collateral, debt],
  )
}
