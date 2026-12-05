import {
  Flex,
  Input,
  Label,
  Stack,
  Text,
  Toggle,
  ToggleLabel,
  ToggleRoot,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { FC } from "react"
import { useFormContext } from "react-hook-form"
import { useTranslation } from "react-i18next"

import { PerpsOrderFormValues } from "@/modules/perps/components/PerpsOrderTicket.form"
import { PRICE_INPUT_PATTERN } from "@/modules/perps/components/PerpsOrderTicket.utils"
import { pctFromEntry } from "@/modules/perps/utils/formulas"
import { isTpslValid } from "@/modules/perps/utils/ticketCta"

type Props = {
  isLong: boolean
  /** The mark for a market order, the limit price for a limit order. */
  entry: number
  quoteCoin: string
}

export const PerpsOrderTicketTpsl: FC<Props> = ({
  isLong,
  entry,
  quoteCoin,
}) => {
  const { t } = useTranslation(["perps", "common"])
  const { watch, setValue } = useFormContext<PerpsOrderFormValues>()
  const isEnabled = watch("tpslEnabled")

  return (
    <Stack gap="m">
      <ToggleRoot justify="space-between">
        <ToggleLabel htmlFor="tpslEnabled" color={getToken("text.medium")}>
          {t("ticket.tpsl")}
        </ToggleLabel>
        <Toggle
          name="tpslEnabled"
          checked={isEnabled}
          onCheckedChange={(checked) => setValue("tpslEnabled", !!checked)}
        />
      </ToggleRoot>
      {isEnabled && (
        <>
          <PriceField
            field="tp"
            label={t("ticket.tpsl.tp", { quote: quoteCoin })}
            isLong={isLong}
            entry={entry}
          />
          <PriceField
            field="sl"
            label={t("ticket.tpsl.sl", { quote: quoteCoin })}
            isLong={isLong}
            entry={entry}
          />
        </>
      )}
    </Stack>
  )
}

type PriceFieldProps = {
  field: "tp" | "sl"
  label: string
  isLong: boolean
  entry: number
}

const PriceField: FC<PriceFieldProps> = ({ field, label, isLong, entry }) => {
  const { t } = useTranslation(["perps", "common"])
  const { watch, setValue } = useFormContext<PerpsOrderFormValues>()
  const value = watch(field)
  const price = Number(value) || 0
  const isValid = isTpslValid({ isLong, entry, [field]: price })

  return (
    <Stack gap="xs">
      <Flex justify="space-between" align="baseline" gap="s">
        <Label
          htmlFor={`tpsl-${field}`}
          fs="p5"
          color={getToken("text.medium")}
        >
          {label}
        </Label>
        {price > 0 && entry > 0 && (
          <Text
            fs="p6"
            color={
              isValid
                ? getToken("text.low")
                : getToken("accents.danger.secondary")
            }
          >
            {t("ticket.tpsl.fromEntry", {
              value: pctFromEntry(price, entry) * 100,
            })}
          </Text>
        )}
      </Flex>
      <Input
        id={`tpsl-${field}`}
        value={value}
        placeholder="0"
        inputMode="decimal"
        onChange={(e) => {
          const next = e.target.value.replace(/,/g, ".")
          if (PRICE_INPUT_PATTERN.test(next)) setValue(field, next)
        }}
      />
    </Stack>
  )
}
