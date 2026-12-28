import {
  Portal,
  Root,
  TooltipContentProps,
  Trigger,
} from "@radix-ui/react-tooltip"
import { FC, ReactNode, useState } from "react"

import { CircleInfo } from "@/assets/icons"
import { BoxProps } from "@/components/Box"
import { ButtonTransparent } from "@/components/Button"
import { Drawer, DrawerBody } from "@/components/Drawer"
import { Flex } from "@/components/Flex"
import { Icon } from "@/components/Icon"
import { Text } from "@/components/Text"
import { useBreakpoints } from "@/theme"
import { getToken } from "@/utils"

import {
  SContent,
  STrigger,
  TooltipMaxWidth,
  TooltipSize,
  tooltipTextFontSize,
} from "./Tooltip.styled"

export type { TooltipMaxWidth, TooltipSize }

export type InfoTooltipProps = {
  text: ReactNode | string
  children?: ReactNode
  size?: TooltipSize
  delayDuration?: number
  side?: TooltipContentProps["side"]
  align?: TooltipContentProps["align"]
  sideOffset?: TooltipContentProps["sideOffset"]
  alignOffset?: TooltipContentProps["alignOffset"]
  asChild?: boolean
  preventDefault?: boolean
  iconColor?: BoxProps["color"]
  /** The surface, border and shadow of a `Paper`, for rich content. */
  paper?: boolean
  /** A theme size or any CSS length; the default 4xl fits a sentence or two. */
  maxWidth?: TooltipMaxWidth
}

export const Tooltip = ({
  text,
  children,
  size = "medium",
  delayDuration,
  side = "top",
  align = "center",
  sideOffset = 3,
  alignOffset = -10,
  asChild = false,
  preventDefault,
  iconColor,
  paper,
  maxWidth,
}: InfoTooltipProps) => {
  const [open, setOpen] = useState(false)
  const { isMobile } = useBreakpoints()

  if (!text) {
    return children
  }

  const content = (
    <Text as="div" fw={500} fs={tooltipTextFontSize[size]}>
      {text}
    </Text>
  )

  if (isMobile && size !== "small") {
    const swallow = (e: React.MouseEvent | React.PointerEvent) => {
      e.preventDefault()
      e.stopPropagation()
    }
    // not on pointer down: the same tap's click would land on the overlay and
    // close the drawer again
    const openDrawer = (e: React.MouseEvent) => {
      // the tap only explains: it must not toggle a label's control or follow
      // a clickable card
      swallow(e)
      setOpen(true)
    }
    const onPointerDown = preventDefault ? swallow : undefined

    const drawer = (
      <Drawer
        open={open}
        onOpenChange={setOpen}
        customTitle=" "
        title="Tooltip"
      >
        <DrawerBody>{content}</DrawerBody>
      </Drawer>
    )

    if (asChild) {
      return (
        <>
          <Flex
            align="center"
            gap="xs"
            asChild
            onClick={openDrawer}
            onPointerDown={onPointerDown}
          >
            {children || <TooltipIcon color={iconColor} />}
          </Flex>
          {drawer}
        </>
      )
    }

    return (
      <>
        <ButtonTransparent
          onClick={openDrawer}
          onPointerDown={onPointerDown}
          sx={{ justifyContent: "start", color: iconColor }}
        >
          {children || <TooltipIcon color={iconColor} />}
        </ButtonTransparent>
        {drawer}
      </>
    )
  }

  const TriggerComp = asChild ? Trigger : STrigger

  return (
    <Root
      delayDuration={delayDuration ?? (size === "small" ? 700 : 0)}
      open={open}
      onOpenChange={setOpen}
    >
      <TriggerComp
        type="button"
        asChild={asChild}
        onClick={(e) => {
          if (preventDefault) {
            e.preventDefault()
            e.stopPropagation()
          }

          setOpen(true)
        }}
        onPointerDown={
          asChild
            ? undefined
            : (e) => {
                e.preventDefault()
                e.stopPropagation()
              }
        }
      >
        {children || <TooltipIcon color={iconColor} />}
      </TriggerComp>
      <Portal>
        <SContent
          size={size}
          paper={paper}
          maxWidth={maxWidth}
          side={side}
          align={align}
          sideOffset={sideOffset}
          alignOffset={alignOffset}
          collisionPadding={12}
        >
          {content}
        </SContent>
      </Portal>
    </Root>
  )
}

export const TooltipIcon: FC<BoxProps> = (props) => (
  <Icon
    sx={{
      cursor: "pointer",
      display: "flex",
      color: getToken("icons.onContainer"),
    }}
    component={CircleInfo}
    size="0.875em"
    {...props}
  />
)
