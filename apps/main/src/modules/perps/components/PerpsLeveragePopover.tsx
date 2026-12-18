import { ArrowRight } from "@galacticcouncil/ui/assets/icons"
import {
  Flex,
  Icon,
  LoadingButton,
  Slider,
  Stack,
  Text,
  Tooltip,
} from "@galacticcouncil/ui/components"
import { getToken, pxToRem } from "@galacticcouncil/ui/utils"
import { FC, useState } from "react"
import { Trans, useTranslation } from "react-i18next"

import { PerpsOrderTicketPill } from "@/modules/perps/components/PerpsOrderTicketPill"
import {
  PerpsPopover,
  PerpsPopoverContent,
  PerpsPopoverTrigger,
} from "@/modules/perps/components/PerpsPopover"
import { useSetLeverage } from "@/modules/perps/PerpsPage.orders"
import { getLeverageMarks } from "@/modules/perps/utils/leverage"
import { useToasts } from "@/states/toasts"

type Props = {
  coin: string
  /** The leverage set on the account for this market. */
  leverage: number
  maxLeverage: number
  /** The account's margin mode, which `updateLeverage` sets alongside leverage. */
  isCross: boolean
  /** Without an account there is nothing to update. */
  disabled: boolean
}

export const PerpsLeveragePopover: FC<Props> = ({
  coin,
  leverage,
  maxLeverage,
  isCross,
  disabled,
}) => {
  const { t } = useTranslation("perps")
  const { pending, edit } = useToasts()
  const setLeverage = useSetLeverage()
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState(leverage)

  const onOpenChange = (next: boolean) => {
    // Every opening starts from what the account has.
    if (next) setValue(leverage)
    setOpen(next)
  }

  const confirm = async () => {
    const toast = { coin, value }
    const id = pending({ title: t("toast.setLeverage.pending", toast) })
    try {
      // Awaited so the toast resolves even if the drawer unmounts the ticket.
      await setLeverage.mutateAsync({ symbol: coin, leverage: value, isCross })
    } catch (error) {
      edit(id, {
        variant: "error",
        title: t("toast.setLeverage.error", {
          error: error instanceof Error ? error.message : String(error),
        }),
      })
      return
    }
    edit(id, {
      variant: "success",
      title: t("toast.setLeverage.success", toast),
    })
    setOpen(false)
  }

  return (
    <PerpsPopover open={open} onOpenChange={onOpenChange}>
      <PerpsPopoverTrigger asChild disabled={disabled}>
        <PerpsOrderTicketPill
          label={t("ticket.leverage")}
          value={t("leverage.value", { value: leverage })}
        />
      </PerpsPopoverTrigger>
      <PerpsPopoverContent
        align="end"
        p="l"
        width={pxToRem(320)}
        maxWidth="calc(100vw - 2rem)"
        aria-label={t("leverage.title")}
      >
        <Stack gap="l">
          <Flex justify="space-between" align="center" gap="s">
            <Text fs="p3" fw={500}>
              {t("leverage.title")}
            </Text>
            <Flex align="center" gap="xs">
              <Text fs="p5" color={getToken("text.medium")}>
                <Trans
                  t={t}
                  i18nKey="leverage.current"
                  values={{ value: leverage }}
                >
                  <Text as="span" fw={600} color={getToken("text.high")} />
                </Trans>
              </Text>
              {value !== leverage && (
                <>
                  <Icon component={ArrowRight} size="s" />
                  <Text fs="p5" fw={600}>
                    {t("leverage.value", { value })}
                  </Text>
                </>
              )}
              <Tooltip text={t("leverage.tooltip")} />
            </Flex>
          </Flex>
          <Slider
            value={value}
            min={1}
            max={maxLeverage}
            step={1}
            onChange={setValue}
            marks={getLeverageMarks(maxLeverage).map((mark) => ({
              value: mark,
              label: t("leverage.value", { value: mark }),
            }))}
          />
          <Text fs="p5" color={getToken("text.medium")}>
            {t("leverage.hint", { value: maxLeverage })}
          </Text>
          <LoadingButton
            variant="primary"
            size="large"
            width="100%"
            isLoading={setLeverage.isPending}
            disabled={value === leverage || setLeverage.isPending}
            onClick={confirm}
          >
            {t("leverage.confirm")}
          </LoadingButton>
        </Stack>
      </PerpsPopoverContent>
    </PerpsPopover>
  )
}
