import { Text, type TextProps, Tooltip } from "@galacticcouncil/ui/components"
import { getToken, pxToRem } from "@galacticcouncil/ui/utils"

type BreakdownValueProps = TextProps & {
  // what the value consists of; without it, the value is plain text
  breakdown: React.ReactNode
  side?: React.ComponentProps<typeof Tooltip>["side"]
  tooltipSize?: React.ComponentProps<typeof Tooltip>["size"]
}

export const BreakdownValue: React.FC<BreakdownValueProps> = ({
  breakdown,
  side = "left",
  tooltipSize,
  ...props
}) => {
  if (!breakdown) return <Text as="span" {...props} />
  return (
    <Tooltip
      side={side}
      size={tooltipSize}
      delayDuration={0}
      maxWidth={pxToRem(288)}
      text={breakdown}
      asChild
    >
      <Text
        as="span"
        decoration={(theme) =>
          `underline dotted color-mix(in srgb, ${getToken("text.low")(theme)} 75%, transparent) 1px`
        }
        sx={{ textUnderlineOffset: pxToRem(3), cursor: "help" }}
        {...props}
      />
    </Tooltip>
  )
}
