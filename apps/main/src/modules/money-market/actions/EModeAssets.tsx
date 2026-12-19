import { Flex, LogoSize, Text, Tooltip } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { CSSProperties, FC } from "react"

import { AssetLogo } from "@/components/AssetLogo"
import {
  SEModeAssets,
  SEModeAssetsMore,
} from "@/modules/money-market/actions/EModeAssets.styled"
import { ReserveDisplay } from "@/modules/money-market/reserves/reserveDisplay"

type Props = {
  readonly assets: ReadonlyArray<ReserveDisplay>
  /** past this many, the last slot becomes a "+N" circle listing the rest */
  readonly max?: number
  readonly size?: LogoSize
  /** which edge stays fixed when the stack fans out on hover */
  readonly anchor?: "start" | "end"
}

export const EModeAssets: FC<Props> = ({
  assets,
  max = Infinity,
  size = "small",
  anchor = "start",
}) => {
  const overflow = assets.length > max
  const shown = overflow ? assets.slice(0, max - 1) : assets
  const rest = overflow ? assets.slice(max - 1) : []

  return (
    <SEModeAssets
      anchor={anchor}
      style={{ "--n": shown.length + Number(overflow) } as CSSProperties}
    >
      {shown.map(({ logoId, name, symbol }, i) => (
        <Tooltip
          key={logoId}
          text={
            <>
              <Text fs="p4" fw={600}>
                {symbol}
              </Text>
              <Text fs="p5">{name}</Text>
            </>
          }
          size="small"
          delayDuration={0}
          asChild
        >
          <span style={{ "--i": i } as CSSProperties}>
            <AssetLogo id={logoId} size={size} collapsed />
          </span>
        </Tooltip>
      ))}
      {overflow && (
        <Tooltip
          text={
            <Flex direction="column" gap="xs">
              {rest.map(({ logoId, symbol }) => (
                <Flex key={logoId} align="center" gap="s">
                  <AssetLogo id={logoId} size="small" collapsed />
                  <Text fs="p5" fw={600}>
                    {symbol}
                  </Text>
                </Flex>
              ))}
            </Flex>
          }
          size="small"
          delayDuration={0}
          asChild
        >
          <SEModeAssetsMore
            size={size}
            style={{ "--i": shown.length } as CSSProperties}
          >
            <Text fs="p6" fw={600} color={getToken("colors.basePalette.white")}>
              +{rest.length}
            </Text>
          </SEModeAssetsMore>
        </Tooltip>
      )}
    </SEModeAssets>
  )
}
