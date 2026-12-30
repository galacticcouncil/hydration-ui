import { CSSProperties, FC, ReactNode } from "react"

import { Flex } from "@/components/Flex"
import { LogoSize } from "@/components/Logo"
import { Text } from "@/components/Text"
import { Tooltip } from "@/components/Tooltip"

import { SLogoStack, SLogoStackMore } from "./LogoStack.styled"

export type LogoStackAnchor = "start" | "end"

export type LogoStackItem = {
  id: string
  label: string
  description?: string
}

export type LogoStackProps = {
  items: ReadonlyArray<LogoStackItem>
  renderLogo: (id: string, size: LogoSize) => ReactNode
  size?: LogoSize
  /** Most circles to show; past it, the last one is a "+N" listing the rest. */
  max?: number
  /** The edge that stays in place when the stack spreads on hover. */
  anchor?: LogoStackAnchor
}

export const LogoStack: FC<LogoStackProps> = ({
  items,
  renderLogo,
  size = "medium",
  max = Infinity,
  anchor = "start",
}) => {
  const overflow = items.length > max
  const shown = overflow ? items.slice(0, max - 1) : items
  const rest = overflow ? items.slice(max - 1) : []

  return (
    <SLogoStack
      size={size}
      anchor={anchor}
      style={{ "--n": shown.length + Number(overflow) } as CSSProperties}
    >
      {shown.map(({ id, label, description }, i) => (
        <Tooltip
          key={id}
          text={
            <>
              <Text fs="p4" fw={600}>
                {label}
              </Text>
              {description && <Text fs="p5">{description}</Text>}
            </>
          }
          size="small"
          delayDuration={0}
          asChild
        >
          <span style={{ "--i": i } as CSSProperties}>
            {renderLogo(id, size)}
          </span>
        </Tooltip>
      ))}
      {overflow && (
        <Tooltip
          text={
            <Flex direction="column" gap="xs">
              {rest.map(({ id, label }) => (
                <Flex key={id} align="center" gap="s">
                  {renderLogo(id, "small")}
                  <Text fs="p5" fw={600}>
                    {label}
                  </Text>
                </Flex>
              ))}
            </Flex>
          }
          size="small"
          delayDuration={0}
          asChild
        >
          <SLogoStackMore
            size={size}
            style={{ "--i": shown.length } as CSSProperties}
          >
            +{rest.length}
          </SLogoStackMore>
        </Tooltip>
      )}
    </SLogoStack>
  )
}
