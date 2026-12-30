import {
  Flex,
  Separator,
  Skeleton,
  Stack,
  Text,
  type TextProps,
} from "@galacticcouncil/ui/components"
import { getToken, pxToRem } from "@galacticcouncil/ui/utils"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { SRows } from "@/modules/strategies/looper/components/Shared/PnlBreakdownList.styled"
import {
  useFormatAssetPnl,
  useFormatPnl,
} from "@/modules/strategies/looper/hooks/useFormatPnl"
import { pnlColor, toShownPnl } from "@/modules/strategies/looper/utils/pnl"
import { type AssetPnl } from "@/modules/strategies/looper/utils/positions"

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
  total:
    | { usd: number | null; percent?: number; isApprox?: boolean }
    | (AssetPnl & { percent: number })
  belowTotal?: PnlBreakdownRow
  notes: string[]
}

export const PnlBreakdownList: React.FC<PnlBreakdownListProps> = ({
  rows,
  isLoading = false,
  totalLabel,
  total,
  belowTotal,
  notes,
}) => {
  const { t } = useTranslation("common")
  const formatPnl = useFormatPnl()
  const formatAssetPnl = useFormatAssetPnl()

  const [wasLoading] = useState(isLoading)

  const renderRow = ({ key, icon, label, value, color }: PnlBreakdownRow) => (
    <Flex key={key} justify="space-between" align="center" gap={pxToRem(48)}>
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
  )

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
              {rows.map(renderRow)}
            </Stack>
          </SRows>
        )
      )}
      {(isLoading || rows.length > 0) && (
        <Separator bg={getToken("text.low")} sx={{ opacity: 0.3 }} />
      )}
      <Flex justify="space-between" gap={pxToRem(48)}>
        <Text fs="p6" fw={600}>
          {totalLabel}
        </Text>
        <Stack align="flex-end">
          <Text
            fs="p6"
            fw={600}
            fontVariantNumeric="tabular-nums"
            color={pnlColor(total.usd ?? 0)}
          >
            {total.usd === null
              ? t("notAvailable")
              : "symbol" in total
                ? formatAssetPnl(total)
                : formatPnl(total.usd, "usd", total.isApprox)}
          </Text>
          {total.percent !== undefined &&
            !!toShownPnl(total.usd ?? 0).value && (
              <Text
                fs="p7"
                lh={1}
                fontVariantNumeric="tabular-nums"
                color={getToken("text.medium")}
              >
                {formatPnl(total.percent, "percent", total.isApprox)}
              </Text>
            )}
        </Stack>
      </Flex>
      {belowTotal && renderRow(belowTotal)}
      {notes.map((note) => (
        <Text key={note} fs="p6" color={getToken("text.medium")}>
          {note}
        </Text>
      ))}
    </Stack>
  )
}
