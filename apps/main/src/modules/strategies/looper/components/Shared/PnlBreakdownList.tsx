import {
  Flex,
  Separator,
  Skeleton,
  Stack,
  Text,
  type TextProps,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { SRows } from "@/modules/strategies/looper/components/Shared/PnlBreakdownList.styled"
import {
  useFormatPnl,
  useFormatRowPnl,
} from "@/modules/strategies/looper/hooks/useFormatPnl"
import {
  pnlAmountColor,
  toShownPnlAmount,
} from "@/modules/strategies/looper/utils/pnl"
import { type PnlAmount } from "@/modules/strategies/looper/utils/positions"

export type PnlBreakdownRow = {
  key: string
  icon?: React.ReactNode
  label: string
  value: React.ReactNode
  color?: TextProps["color"]
}

type PnlBreakdownListProps = {
  rows: PnlBreakdownRow[]
  isLoading?: boolean
  totalLabel: string
  total: PnlAmount & { percent?: number; isApprox?: boolean }
  notes: string[]
}

export const PnlBreakdownList: React.FC<PnlBreakdownListProps> = ({
  rows,
  isLoading = false,
  totalLabel,
  total,
  notes,
}) => {
  const { t } = useTranslation("common")
  const formatPnl = useFormatPnl()
  const formatRowPnl = useFormatRowPnl()

  // rows that were there from the start come in with the tooltip itself
  const [wasLoading] = useState(isLoading)

  const usd =
    total.unit === "asset" && total.usd !== null
      ? formatPnl(total.usd, "usd")
      : null
  const percent =
    total.percent === undefined ? null : formatPnl(total.percent, "percent")
  const otherUnits = usd && percent ? `${usd} (${percent})` : (usd ?? percent)

  return (
    <Stack gap="s">
      {isLoading ? (
        <Text as="div" fs="p6">
          <Skeleton height="1em" />
        </Text>
      ) : (
        rows.length > 0 && (
          <SRows isExpanding={wasLoading}>
            <Stack gap="s" justify="center">
              {rows.map(({ key, icon, label, value, color }) => (
                <Flex key={key} justify="space-between" align="center" gap="l">
                  <Flex align="center" gap="s">
                    {icon}
                    <Text fs="p6" color={getToken("text.high")}>
                      {label}
                    </Text>
                  </Flex>
                  <Text
                    as="span"
                    fs="p6"
                    fw={600}
                    fontVariantNumeric="tabular-nums"
                    whiteSpace="nowrap"
                    color={color}
                  >
                    {value}
                  </Text>
                </Flex>
              ))}
            </Stack>
          </SRows>
        )
      )}
      {(isLoading || rows.length > 0) && (
        // the default separator has the tooltip's own background color
        <Separator bg={getToken("text.low")} sx={{ opacity: 0.3 }} />
      )}
      <Flex justify="space-between" gap="l">
        <Text fs="p6" fw={600}>
          {totalLabel}
        </Text>
        <Stack align="flex-end">
          <Text
            fs="p6"
            fw={600}
            fontVariantNumeric="tabular-nums"
            color={pnlAmountColor(total)}
          >
            {formatRowPnl(total) ?? t("notAvailable")}
          </Text>
          {otherUnits && toShownPnlAmount(total).value !== 0 && (
            <Text
              fs="p7"
              lh={1}
              fontVariantNumeric="tabular-nums"
              color={getToken("text.medium")}
            >
              {otherUnits}
            </Text>
          )}
        </Stack>
      </Flex>
      {notes.map((note) => (
        <Text key={note} fs="p6" color={getToken("text.medium")}>
          {note}
        </Text>
      ))}
    </Stack>
  )
}
