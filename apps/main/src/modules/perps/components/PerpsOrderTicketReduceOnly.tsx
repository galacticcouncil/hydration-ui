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
  coin: string
  hasPosition: boolean
}

export const PerpsOrderTicketReduceOnly: FC<Props> = ({
  coin,
  hasPosition,
}) => {
  const { t } = useTranslation("perps")
  const { watch, setValue } = useFormContext<PerpsOrderFormValues>()
  const reduceOnly = watch("reduceOnly") && hasPosition

  const toggle = (
    <ToggleRoot justify="space-between">
      <ToggleLabel
        htmlFor="reduceOnly"
        color={hasPosition ? getToken("text.medium") : getToken("text.low")}
      >
        {t("ticket.reduceOnly")}
      </ToggleLabel>
      <Toggle
        name="reduceOnly"
        checked={reduceOnly}
        disabled={!hasPosition}
        onCheckedChange={(checked) => setValue("reduceOnly", !!checked)}
      />
    </ToggleRoot>
  )

  if (hasPosition) return toggle

  return (
    <Tooltip text={t("ticket.reduceOnly.noPosition", { coin })} asChild>
      <div>{toggle}</div>
    </Tooltip>
  )
}
