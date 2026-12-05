import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Flex,
  MenuItemLabel,
  MenuSelectionItem,
  Tooltip,
} from "@galacticcouncil/ui/components"
import { FC, useState } from "react"
import { useTranslation } from "react-i18next"

import { PerpsOrderTicketPill } from "@/modules/perps/components/PerpsOrderTicketPill"
import { useSetLeverage } from "@/modules/perps/PerpsPage.orders"
import { useToasts } from "@/states/toasts"

type Props = {
  coin: string
  /** The leverage set on the account, which `updateLeverage` resends. */
  leverage: number
  /** The account's margin mode for this market. */
  isCross: boolean
  /** The market allows isolated margin only. */
  isIsolatedOnly: boolean
  /** Why the mode can't change right now (an open position or orders). */
  lockReason: string | null
  /** Without an account there is nothing to update. */
  disabled: boolean
}

export const PerpsMarginModeDropdown: FC<Props> = ({
  coin,
  leverage,
  isCross,
  isIsolatedOnly,
  lockReason,
  disabled,
}) => {
  const { t } = useTranslation("perps")
  const { pending, edit } = useToasts()
  const setLeverage = useSetLeverage()
  const [open, setOpen] = useState(false)

  const label = (cross: boolean) =>
    t(cross ? "marginMode.cross" : "marginMode.isolated")

  const select = async (cross: boolean) => {
    setOpen(false)
    if (cross === isCross) return

    const toast = { coin, mode: label(cross) }
    const id = pending({ title: t("toast.setMarginMode.pending", toast) })
    try {
      // Awaited so the toast resolves even if the drawer unmounts the ticket.
      await setLeverage.mutateAsync({ symbol: coin, leverage, isCross: cross })
    } catch (error) {
      edit(id, {
        variant: "error",
        title: t("toast.setMarginMode.error", {
          error: error instanceof Error ? error.message : String(error),
        }),
      })
      return
    }
    edit(id, {
      variant: "success",
      title: t("toast.setMarginMode.success", toast),
    })
  }

  const pill = (
    <PerpsOrderTicketPill
      label={t("marginMode.title")}
      value={label(isCross)}
      disabled={disabled || !!lockReason || setLeverage.isPending}
    />
  )

  if (lockReason) {
    return (
      <Tooltip text={lockReason} asChild>
        <Flex as="span" flex={1}>
          {pill}
        </Flex>
      </Tooltip>
    )
  }

  const options = [
    { isCross: true, isDisabled: isIsolatedOnly },
    { isCross: false, isDisabled: false },
  ]

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>{pill}</DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        size="small"
        sx={{ minWidth: "var(--radix-dropdown-menu-trigger-width)" }}
      >
        {options.map((option) => {
          const item = (
            <DropdownMenuItem
              key={String(option.isCross)}
              disabled={option.isDisabled}
              asChild
            >
              <MenuSelectionItem
                disabled={option.isDisabled}
                onClick={() => !option.isDisabled && select(option.isCross)}
              >
                <MenuItemLabel>{label(option.isCross)}</MenuItemLabel>
              </MenuSelectionItem>
            </DropdownMenuItem>
          )

          return option.isDisabled ? (
            <Tooltip
              key={String(option.isCross)}
              text={t("marginMode.crossUnavailable", { coin })}
              asChild
            >
              {item}
            </Tooltip>
          ) : (
            item
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
