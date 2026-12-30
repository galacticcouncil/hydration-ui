import {
  Flex,
  Skeleton,
  Stack,
  Text,
  Tooltip,
  ValueStats,
  ValueStatsBottomValue,
  ValueStatsLabel,
} from "@galacticcouncil/ui/components"

import { AssetLogo } from "@/components/AssetLogo"

type LooperDetailStatProps = {
  label: string
  tooltip?: string
  value: React.ReactNode
  bottom?: React.ReactNode
  logoId?: string
  isLoading?: boolean
}

export const LooperDetailStat: React.FC<LooperDetailStatProps> = ({
  label,
  tooltip,
  value,
  bottom,
  logoId,
  isLoading,
}) => {
  const text = (
    <Text as="div" fs="p3" fw={500} lh={1}>
      {isLoading ? <Skeleton width="4em" height="1em" /> : value}
    </Text>
  )
  const bottomValue = bottom && (
    <ValueStatsBottomValue>{bottom}</ValueStatsBottomValue>
  )

  return (
    <ValueStats
      wrap
      size="small"
      font="secondary"
      customLabel={
        <ValueStatsLabel>
          {tooltip ? (
            <Flex as="span" align="center" gap="xs">
              {label}
              <Tooltip text={tooltip} />
            </Flex>
          ) : (
            label
          )}
        </ValueStatsLabel>
      }
      customValue={
        logoId ? (
          <Flex align="center" gap="s">
            <AssetLogo id={logoId} size="small" />
            <Stack gap="xs">
              {text}
              {bottomValue}
            </Stack>
          </Flex>
        ) : (
          text
        )
      }
      customBottomLabel={!logoId && bottomValue}
    />
  )
}
