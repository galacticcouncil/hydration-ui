import {
  Grid,
  Input,
  Label,
  Slider,
  Stack,
  Summary,
  SummaryRow,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { FC } from "react"
import { useFormContext } from "react-hook-form"
import { useTranslation } from "react-i18next"

import { PRICE_INPUT_PATTERN } from "@/modules/perps/components/PerpsOrderTicket.utils"
import { PerpsTpslFormValues } from "@/modules/perps/components/PerpsTpsl.form"
import { STpslSlider } from "@/modules/perps/components/PerpsTpsl.styled"
import {
  estPnl,
  pctFromEntry,
  priceFromPct,
  sideOf,
} from "@/modules/perps/utils/formulas"
import { isTpslValid } from "@/modules/perps/utils/ticketCta"
import {
  formatPctInput,
  pctFromSlider,
  roundPerpPrice,
  sliderFromPct,
  TpslKind,
} from "@/modules/perps/utils/tpsl"

const PCT_INPUT_PATTERN = /^[-+]?\d*\.?\d*$/

/** Minor ticks every 5% of the range, labelled at both ends. */
const TICK_COUNT = 20

export const TPSL_ACCENTS = {
  tp: getToken("details.values.positive"),
  sl: getToken("details.values.negative"),
}

export const TPSL_TITLE_KEYS = {
  tp: "tpsl.takeProfit",
  sl: "tpsl.stopLoss",
} as const satisfies Record<TpslKind, string>

type Props = {
  kind: TpslKind
  isLong: boolean
  /** The position's entry: % from entry and Est. PnL are measured from it. */
  entry: number
  /** TP and SL must sit on the right side of mark. */
  mark: number
  /** Base units the TP/SL closes. */
  size: number
  /** The slider's end, in percent from entry. */
  sliderMax: number
  szDecimals: number
  quote: string
}

export const PerpsTpslSection: FC<Props> = ({
  kind,
  isLong,
  entry,
  mark,
  size,
  sliderMax,
  szDecimals,
  quote,
}) => {
  const { t } = useTranslation(["perps", "common"])
  const { watch, setValue } = useFormContext<PerpsTpslFormValues>()
  const { price, pct, limit } = watch(kind)
  const accent = TPSL_ACCENTS[kind]
  const id = `tpsl-${kind}`

  const trigger = Number(price) || 0
  const isInvalid =
    trigger > 0 && !isTpslValid({ isLong, entry: mark, [kind]: trigger })
  const exit = Number(limit) || trigger
  const pnl = exit > 0 ? estPnl(exit, entry, size, sideOf(isLong)) : null

  const sliderValue = sliderFromPct(kind, isLong, Number(pct) || 0, sliderMax)
  const edgeLabel = t("common:percent", {
    value: pctFromSlider(kind, isLong, sliderMax),
    signDisplay: "exceptZero",
    maximumFractionDigits: 2,
  })

  const onPriceChange = (value: string) => {
    if (!PRICE_INPUT_PATTERN.test(value)) return
    const next = Number(value) || 0
    setValue(`${kind}.price`, value)
    setValue(
      `${kind}.pct`,
      next > 0 && entry > 0
        ? formatPctInput(pctFromEntry(next, entry) * 100)
        : "",
    )
  }

  const onPctChange = (value: string) => {
    if (!PCT_INPUT_PATTERN.test(value)) return
    const next = Number(value)
    setValue(`${kind}.pct`, value)
    setValue(
      `${kind}.price`,
      value && Number.isFinite(next)
        ? roundPerpPrice(priceFromPct(next / 100, entry), szDecimals)
        : "",
    )
  }

  // 0% would put the trigger at entry; the slider's start clears the side.
  const onSliderChange = (value: number) => {
    if (value <= 0) {
      setValue(`${kind}.price`, "")
      setValue(`${kind}.pct`, "")
      return
    }
    const next = pctFromSlider(kind, isLong, value)
    setValue(
      `${kind}.price`,
      roundPerpPrice(priceFromPct(next / 100, entry), szDecimals),
    )
    setValue(`${kind}.pct`, formatPctInput(next))
  }

  const onLimitChange = (value: string) => {
    if (PRICE_INPUT_PATTERN.test(value)) setValue(`${kind}.limit`, value)
  }

  const inputSx = { "& input": { textAlign: "end" } } as const

  return (
    <Stack gap="m">
      <Text fs="p3" fw={500} color={accent}>
        {t(TPSL_TITLE_KEYS[kind])}
      </Text>

      {/* Below md each label sits above its inputs (spec §10.6). */}
      <Grid
        columns={["minmax(0, 1fr)", null, "minmax(0, 2fr) minmax(0, 3fr)"]}
        columnGap="m"
        rowGap={["s", null, "m"]}
        align="center"
      >
        <Stack>
          <Label htmlFor={`${id}-price`} fs="p4">
            {t("tpsl.trigger")}
          </Label>
          <Text fs="p6" color={getToken("text.medium")}>
            {t("tpsl.fromEntry")}
          </Text>
        </Stack>
        <Grid columns="minmax(0, 3fr) minmax(0, 2fr)" gap="s">
          <Input
            id={`${id}-price`}
            value={price}
            placeholder="0"
            inputMode="decimal"
            unit={quote}
            isError={isInvalid}
            sx={inputSx}
            onChange={(e) => onPriceChange(e.target.value.replace(/,/g, "."))}
          />
          <Input
            aria-label={t("tpsl.fromEntry")}
            value={pct}
            placeholder="0"
            inputMode="decimal"
            unit="%"
            sx={{ "& input": { textAlign: "end", color: accent } }}
            onChange={(e) => onPctChange(e.target.value.replace(/,/g, "."))}
          />
        </Grid>

        <Label htmlFor={`${id}-limit`} fs="p4">
          {t("tpsl.limit")}
        </Label>
        <Input
          id={`${id}-limit`}
          value={limit}
          placeholder={t("tpsl.limit.market")}
          inputMode="decimal"
          unit={quote}
          sx={inputSx}
          onChange={(e) => onLimitChange(e.target.value.replace(/,/g, "."))}
        />
      </Grid>

      <STpslSlider kind={kind}>
        <Slider
          value={sliderValue}
          min={0}
          max={sliderMax}
          step={0.01}
          onChange={onSliderChange}
          marks={Array.from({ length: TICK_COUNT + 1 }, (_, i) => ({
            value: (sliderMax * i) / TICK_COUNT,
            label:
              i === 0
                ? t("common:percent", { value: 0 })
                : i === TICK_COUNT
                  ? edgeLabel
                  : undefined,
          }))}
        />
      </STpslSlider>

      <Summary>
        <SummaryRow
          label={t("tpsl.estPnl")}
          content={
            pnl === null ? (
              t("common:notAvailable")
            ) : (
              <Text
                fs="p4"
                fw={500}
                color={
                  pnl >= 0
                    ? getToken("details.values.positive")
                    : getToken("details.values.negative")
                }
              >
                {t("common:currency", {
                  value: pnl,
                  signDisplay: "exceptZero",
                })}
              </Text>
            )
          }
        />
      </Summary>
    </Stack>
  )
}
