import { Flex, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { FC } from "react"
import { useFormContext } from "react-hook-form"
import { useTranslation } from "react-i18next"

import { PerpsCoinLogo } from "@/modules/perps/components/PerpsCoinLogo"
import { PerpsOrderFormValues } from "@/modules/perps/components/PerpsOrderTicket.form"
import {
  SMarketButton,
  SMarketPrice,
  SPriceInput,
} from "@/modules/trade/swap/components/QuotedPriceField/QuotedPriceField.styled"

type Props = {
  baseCoin: string
  quoteCoin: string
  isSpot: boolean
  /** Mid of the best bid and ask. */
  midPx: string
}

/** Laid out like the trade page's limit rate field. */
export const PerpsOrderTicketLimitPrice: FC<Props> = ({
  baseCoin,
  quoteCoin,
  isSpot,
  midPx,
}) => {
  const { t } = useTranslation(["perps", "trade", "common"])
  const { watch, setValue } = useFormContext<PerpsOrderFormValues>()
  const limitPrice = watch("limitPrice")
  const hasMid = Number(midPx) > 0
  const setMid = () => setValue("limitPrice", midPx)

  return (
    <Flex direction="column" gap="xs" sx={{ minWidth: 0 }}>
      <Text fw={500} lh={1} fs="p5" color={getToken("text.medium")}>
        {t("ticket.limitPrice", { quote: quoteCoin })}
      </Text>

      <Flex align="center" gap="s" py="s" sx={{ minWidth: 0 }}>
        <Flex align="center" gap="xs" sx={{ flexShrink: 0 }}>
          <PerpsCoinLogo coin={baseCoin} isSpot={isSpot} size="small" />
          <Text fw={500} fs="p4" whiteSpace="nowrap">
            {t("trade:limit.priceUnit", { symbol: baseCoin })}
          </Text>
        </Flex>
        <SPriceInput
          variant="embedded"
          customSize="small"
          value={limitPrice}
          valueIsNumericString
          allowNegative={false}
          suffix={` ${quoteCoin}`}
          placeholder="0"
          onValueChange={({ value }, { source }) => {
            if (source === "event") setValue("limitPrice", value)
          }}
        />
      </Flex>

      {hasMid && (
        <Flex justify="flex-end">
          <SMarketButton type="button" onClick={setMid}>
            {t("ticket.mid")}{" "}
            <SMarketPrice>
              {t("common:number", { value: Number(midPx) })}
            </SMarketPrice>
          </SMarketButton>
        </Flex>
      )}
    </Flex>
  )
}
