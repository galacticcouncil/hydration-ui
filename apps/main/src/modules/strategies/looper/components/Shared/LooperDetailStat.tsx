import {
  Flex,
  Skeleton,
  Stack,
  Text,
  ValueStats,
  ValueStatsBottomValue,
} from "@galacticcouncil/ui/components"

import { AssetLogo } from "@/components/AssetLogo"

type LooperDetailStatProps = {
  label: string
  value: React.ReactNode
  bottom?: React.ReactNode
  logoId?: string
  isLoading?: boolean
}

export const LooperDetailStat: React.FC<LooperDetailStatProps> = ({
  label,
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
      label={label}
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
