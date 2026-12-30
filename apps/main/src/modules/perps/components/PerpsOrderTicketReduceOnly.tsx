import {
  Toggle,
  ToggleLabel,
  ToggleRoot,
  Tooltip,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { FC } from "react"
import { useFormContext } from "react-hook-form"
import { useTranslation } from "react-i18next"

import { PerpsOrderFormValues } from "@/modules/perps/components/PerpsOrderTicket.form"

type Props = {
  /** Why the order can't be reduce-only, or null when it can. */
  lockReason: string | null
}

export const PerpsOrderTicketReduceOnly: FC<Props> = ({ lockReason }) => {
  const { t } = useTranslation("perps")
  const { watch, setValue } = useFormContext<PerpsOrderFormValues>()
  const reduceOnly = watch("reduceOnly") && !lockReason

  const toggle = (
    <ToggleRoot justify="space-between">
      <ToggleLabel
        htmlFor="reduceOnly"
        color={lockReason ? getToken("text.low") : getToken("text.medium")}
      >
        {t("ticket.reduceOnly")}
      </ToggleLabel>
      <Toggle
        name="reduceOnly"
        checked={reduceOnly}
        disabled={!!lockReason}
        onCheckedChange={(checked) => setValue("reduceOnly", !!checked)}
      />
    </ToggleRoot>
  )

  if (!lockReason) return toggle

  return (
    <Tooltip text={lockReason} asChild>
      <div>{toggle}</div>
    </Tooltip>
  )
}
