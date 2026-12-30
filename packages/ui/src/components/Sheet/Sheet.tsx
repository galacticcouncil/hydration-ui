import * as DialogPrimitive from "@radix-ui/react-dialog"
import { X } from "lucide-react"
import { FC, Ref } from "react"

import { BoxProps } from "@/components/Box"
import { FlexProps } from "@/components/Flex"
import { ScrollArea } from "@/components/ScrollArea"

import {
  SSheetBody,
  SSheetClose,
  SSheetContent,
  SSheetHeader,
  SSheetOverlay,
  SSheetPaper,
  SSheetTitle,
  SSheetTitleContainer,
  SSheetWrapper,
} from "./Sheet.styled"

const SheetRoot = DialogPrimitive.Root

const SheetTrigger = DialogPrimitive.Trigger

const SheetPortal = DialogPrimitive.Portal

const SheetCloseTrigger = DialogPrimitive.Close

const SheetClose: FC<
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Close>
> = (props) => {
  return (
    <SSheetClose icon={X} variant="ghost" size="medium" asChild align="right">
      <DialogPrimitive.Close {...props} />
    </SSheetClose>
  )
}

const SheetOverlay: FC<
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay> & {
    ref?: Ref<React.ElementRef<typeof DialogPrimitive.Overlay>>
  }
> = ({ ref, ...props }) => <SSheetOverlay ref={ref} {...props} />

const SheetContent: FC<
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
    ref?: Ref<React.ElementRef<typeof DialogPrimitive.Content>>
  }
> = ({ children, ref, ...props }) => (
  <SheetPortal>
    <SheetOverlay />
    <SSheetWrapper>
      <SSheetContent ref={ref} {...props}>
        <SSheetPaper>{children}</SSheetPaper>
      </SSheetContent>
    </SSheetWrapper>
  </SheetPortal>
)

const SheetTitle: FC<
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title> & {
    ref?: Ref<React.ElementRef<typeof DialogPrimitive.Title>>
  }
> = ({ children, ref, ...props }) => (
  <DialogPrimitive.Title ref={ref} asChild {...props}>
    <SSheetTitle as="h2">{children}</SSheetTitle>
  </DialogPrimitive.Title>
)

type SheetHeaderProps = Omit<FlexProps, "title"> & {
  title?: string
}

const SheetHeader: FC<SheetHeaderProps> = ({ title, ...props }) => (
  <SSheetHeader {...props}>
    <SSheetTitleContainer>
      <SheetTitle>{title || <>&nbsp;</>}</SheetTitle>
      <SheetClose />
    </SSheetTitleContainer>
  </SSheetHeader>
)

type SheetBodyProps = BoxProps & {
  scrollable?: boolean
}

const SheetBody = ({
  scrollable = true,
  children,
  maxHeight,
  ...props
}: SheetBodyProps) => {
  if (scrollable) {
    return (
      <ScrollArea
        sx={{
          flex: 1,
          height: "auto",
          minHeight: 0,
          // capped here, not inside: the scrollbar only updates when the viewport
          // or its content resizes. minHeight fills the full-height sheet.
          "& > [data-radix-scroll-area-viewport]": {
            minHeight: "100%",
            maxHeight: maxHeight ?? "calc(75vh - var(--modal-block-offset))",
          },
        }}
      >
        <SSheetBody {...props}>{children}</SSheetBody>
      </ScrollArea>
    )
  }
  return (
    <SSheetBody {...props} maxHeight={maxHeight}>
      {children}
    </SSheetBody>
  )
}

export type SheetProps = React.ComponentProps<typeof SheetRoot> & {
  title?: string
  disableInteractOutside?: boolean
}

const Sheet = ({
  title,
  disableInteractOutside = false,
  children,
  ...props
}: SheetProps) => {
  return (
    <SheetRoot {...props}>
      <SheetContent
        onInteractOutside={
          disableInteractOutside ? (e) => e.preventDefault() : undefined
        }
      >
        <SheetHeader title={title} />
        <SheetBody>{children}</SheetBody>
      </SheetContent>
    </SheetRoot>
  )
}

export {
  Sheet,
  SheetBody,
  SheetClose,
  SheetCloseTrigger,
  SheetContent,
  SheetHeader,
  SheetOverlay,
  SheetPortal,
  SheetRoot,
  SheetTitle,
  SheetTrigger,
}
