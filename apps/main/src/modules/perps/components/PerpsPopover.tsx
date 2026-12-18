import { PaperProps } from "@galacticcouncil/ui/components"
import {
  Anchor,
  Content,
  PopoverContentProps,
  Portal,
  Root,
  Trigger,
} from "@radix-ui/react-popover"
import { FC } from "react"

import { SPerpsPopoverContent } from "@/modules/perps/components/PerpsPopover.styled"

export const PerpsPopover = Root
export const PerpsPopoverTrigger = Trigger
export const PerpsPopoverAnchor = Anchor

type Props = Pick<
  PopoverContentProps,
  | "align"
  | "sideOffset"
  | "side"
  | "children"
  | "onOpenAutoFocus"
  | "onInteractOutside"
> &
  Omit<PaperProps, "children">

export const PerpsPopoverContent: FC<Props> = ({
  align = "start",
  sideOffset = 8,
  side,
  children,
  onOpenAutoFocus,
  onInteractOutside,
  ...props
}) => (
  <Portal>
    <Content
      align={align}
      sideOffset={sideOffset}
      side={side}
      onOpenAutoFocus={onOpenAutoFocus}
      onInteractOutside={onInteractOutside}
      asChild
    >
      <SPerpsPopoverContent {...props}>{children}</SPerpsPopoverContent>
    </Content>
  </Portal>
)
