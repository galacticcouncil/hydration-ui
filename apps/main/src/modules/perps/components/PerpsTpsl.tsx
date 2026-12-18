import { MIN_ORDER_NOTIONAL_USD } from "@galacticcouncil/hyperliquid/config"
import {
  AssetInput,
  Button,
  Modal,
  ModalBody,
  ModalContentDivider,
  ModalFooter,
  Stack,
  Summary,
  SummaryRow,
  Text,
  ToggleGroup,
  ToggleGroupItem,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { FC, useState } from "react"
import { FormProvider } from "react-hook-form"
import { useTranslation } from "react-i18next"

import { PerpsCoinLogo } from "@/modules/perps/components/PerpsCoinLogo"
import {
  floorTo,
  formatSizeInput,
  sizeFromPercent,
  toBaseSize,
} from "@/modules/perps/components/PerpsOrderTicket.utils"
import { PerpsPositionModalHeader } from "@/modules/perps/components/PerpsPositionModalHeader"
import {
  EMPTY_TPSL_SIDE,
  PerpsTpslSideValues,
  usePerpsTpslForm,
} from "@/modules/perps/components/PerpsTpsl.form"
import {
  PerpsTpslDraft,
  PerpsTpslReview,
} from "@/modules/perps/components/PerpsTpslReview"
import {
  PerpsTpslSection,
  TPSL_TITLE_KEYS,
} from "@/modules/perps/components/PerpsTpslSection"
import { PerpsPosition, useAllMarkets } from "@/modules/perps/PerpsPage.data"
import { useUpdateTpsl } from "@/modules/perps/PerpsPage.orders"
import { CLOSE_PERCENTS } from "@/modules/perps/utils/closePosition"
import { pctFromEntry } from "@/modules/perps/utils/formulas"
import { getMarketPair } from "@/modules/perps/utils/pair"
import {
  PositionTpsl,
  PositionTrigger,
} from "@/modules/perps/utils/positionTpsl"
import {
  formatPctInput,
  getTpslCta,
  getTpslPlan,
  getTpslSliderMax,
  hasTpslChanges,
  TpslScope,
  TpslTrigger,
} from "@/modules/perps/utils/tpsl"
import { useToasts } from "@/states/toasts"

type Props = {
  position: PerpsPosition | null
  onClose: () => void
}

export const PerpsTpsl: FC<Props> = ({ position, onClose }) => (
  <Modal
    variant="auto"
    open={!!position}
    onOpenChange={(open) => !open && onClose()}
  >
    {position && (
      <PerpsTpslContent
        key={position.coin}
        position={position}
        onClose={onClose}
      />
    )}
  </Modal>
)

type ContentProps = {
  position: PerpsPosition
  onClose: () => void
}

/** An existing order as the form shows it; % from entry is derived. */
const toSideValues = (
  trigger: PositionTrigger | null,
  entry: number,
): PerpsTpslSideValues =>
  trigger
    ? {
        price: trigger.triggerPx,
        pct: formatPctInput(
          pctFromEntry(Number(trigger.triggerPx), entry) * 100,
        ),
        limit: trigger.limitPx ?? "",
      }
    : EMPTY_TPSL_SIDE

/** A side as it would be sent, or null when it's empty. */
const toTrigger = ({
  price,
  limit,
}: PerpsTpslSideValues): TpslTrigger | null =>
  Number(price) > 0
    ? { triggerPx: price, limitPx: Number(limit) > 0 ? limit : null }
    : null

const PerpsTpslContent: FC<ContentProps> = ({ position, onClose }) => {
  const { t } = useTranslation(["perps", "common"])
  const { coin, isLong, entryPx } = position
  const { base, quote } = getMarketPair(coin)

  const { markets } = useAllMarkets()
  const market = markets.find((m) => m.type === "perp" && m.symbol === coin)
  const szDecimals = market?.szDecimals ?? 0
  const mark = Number(market?.markPx) || position.markPx || 0

  // What the modal opened with: edits are measured against it, and replaced
  // or cleared sides cancel exactly these orders.
  const [existing] = useState<PositionTpsl>(() => ({
    tp: position.tp,
    sl: position.sl,
  }))
  const [prefill] = useState(() => ({
    tp: toSideValues(existing.tp, entryPx),
    sl: toSideValues(existing.sl, entryPx),
  }))

  const form = usePerpsTpslForm(prefill)
  const { watch, setValue } = form
  const [scope, size, sizeUnit, percent, tpSide, slSide] = watch([
    "scope",
    "size",
    "sizeUnit",
    "percent",
    "tp",
    "sl",
  ])

  const [draft, setDraft] = useState<PerpsTpslDraft | null>(null)
  const updateTpsl = useUpdateTpsl()
  const { pending, edit } = useToasts()

  const isPartial = scope === "partial"
  const isBase = sizeUnit === "base"

  // A selected share is authoritative, as on Close: converting a cent-rounded
  // USDC input back would fall just short of it.
  const partialSize =
    percent === 100
      ? position.size
      : floorTo(
          percent
            ? (position.size * percent) / 100
            : toBaseSize(size, sizeUnit, mark),
          szDecimals,
        )
  const tpslSize = isPartial ? partialSize : position.size

  const sizeInput = percent
    ? sizeFromPercent(percent, position.size, sizeUnit, mark, szDecimals)
    : size

  const next = { tp: toTrigger(tpSide), sl: toTrigger(slSide) }
  const plan = getTpslPlan(scope, existing, next)

  const cta = getTpslCta({
    scope,
    size: partialSize,
    positionSize: position.size,
    mark,
    isLong,
    tp: Number(next.tp?.triggerPx) || null,
    sl: Number(next.sl?.triggerPx) || null,
    hasChanges: hasTpslChanges(plan),
  })

  const getSizeError = () => {
    if (cta === "exceedsPosition") return t("close.error.exceedsPosition")
    if (cta === "minimum")
      return t("close.error.minimum", { value: MIN_ORDER_NOTIONAL_USD })
    return undefined
  }

  const getCtaLabel = () => {
    switch (cta) {
      case "enterSize":
        return t("ticket.cta.enterSize")
      case "exceedsPosition":
      case "minimum":
        return getSizeError()
      case "enterTpsl":
        return t("tpsl.cta.enterTpsl")
      case "invalidTpsl":
        return t("ticket.cta.invalidTpsl")
      case "noChanges":
        return t("tpsl.cta.noChanges")
      case "review":
        return t("tpsl.cta.review")
    }
  }

  // The sections show the whole-position TP/SL; a partial one starts empty,
  // since it's placed next to them rather than replacing them.
  const onScopeChange = (value: string) => {
    if (value !== "entire" && value !== "partial") return
    setValue("scope", value satisfies TpslScope)
    const sides = value === "entire" ? prefill : null
    setValue("tp", sides?.tp ?? EMPTY_TPSL_SIDE)
    setValue("sl", sides?.sl ?? EMPTY_TPSL_SIDE)
  }

  const submit = async ({ scope, size, plan }: PerpsTpslDraft) => {
    const id = pending({ title: t("toast.tpsl.pending", { coin }) })
    const isEntire = scope === "entire"

    let issues
    try {
      issues = await updateTpsl.mutateAsync({
        symbol: coin,
        isLong,
        // A whole-position TP/SL is sized to the position as it is now.
        size: isEntire ? position.szi.replace("-", "") : String(size),
        scope: isEntire ? "position" : "partial",
        ...plan,
      })
    } catch (error) {
      edit(id, {
        variant: "error",
        title: t("toast.tpsl.error", {
          error: error instanceof Error ? error.message : String(error),
        }),
      })
      return
    }

    edit(
      id,
      issues.length
        ? {
            variant: "warning",
            title: t("toast.tpsl.partial", {
              coin,
              error: issues
                .map(
                  ({ kind, error }) => `${t(TPSL_TITLE_KEYS[kind])}: ${error}`,
                )
                .join("; "),
            }),
          }
        : { variant: "success", title: t("toast.tpsl.success", { coin }) },
    )
    onClose()
  }

  const header = (
    <PerpsPositionModalHeader title={t("tpsl.title")} position={position} />
  )

  if (draft) {
    return (
      <>
        {header}
        <PerpsTpslReview
          position={position}
          existing={existing}
          draft={draft}
          isPending={updateTpsl.isPending}
          onBack={() => setDraft(null)}
          onConfirm={() => submit(draft)}
        />
      </>
    )
  }

  const onSizeChange = (value: string) => {
    setValue("size", value)
    setValue("percent", null)
  }

  const onUnitSwitch = () => {
    const next = isBase ? "quote" : "base"
    setValue("sizeUnit", next)
    setValue("size", formatSizeInput(partialSize, next, mark, szDecimals))
  }

  const pnlColor =
    position.pnl >= 0
      ? getToken("details.values.positive")
      : getToken("details.values.negative")
  const formatPrice = (value: number | null) =>
    value === null ? t("common:notAvailable") : t("common:number", { value })

  const sectionProps = {
    isLong,
    entry: entryPx,
    mark,
    size: tpslSize,
    szDecimals,
    quote,
  }

  return (
    <FormProvider {...form}>
      {header}
      <ModalBody>
        <Stack gap="l">
          <ToggleGroup
            type="single"
            fullWidth
            value={scope}
            onValueChange={onScopeChange}
          >
            <ToggleGroupItem value="entire">{t("tpsl.entire")}</ToggleGroupItem>
            <ToggleGroupItem value="partial">
              {t("tpsl.partial")}
            </ToggleGroupItem>
          </ToggleGroup>

          {isPartial && (
            <>
              <AssetInput
                label={t("tpsl.size")}
                asset={{
                  symbol: isBase ? base : quote,
                  icon: <PerpsCoinLogo coin={isBase ? base : quote} />,
                }}
                onAssetClick={mark > 0 ? onUnitSwitch : undefined}
                value={sizeInput}
                onChange={onSizeChange}
                displayValue={
                  partialSize > 0 &&
                  `${t("common:approx.short")} ${t("common:currency", {
                    value: isBase ? partialSize * mark : partialSize,
                    symbol: isBase ? quote : base,
                  })}`
                }
                balance={{
                  label: t("close.position"),
                  value: t("common:number", { value: position.size }),
                }}
                amountError={getSizeError()}
              />
              <ToggleGroup
                type="single"
                fullWidth
                value={percent ? String(percent) : ""}
                onValueChange={(value) => {
                  const next = CLOSE_PERCENTS.find((p) => String(p) === value)
                  if (next) setValue("percent", next)
                }}
              >
                {CLOSE_PERCENTS.map((value) => (
                  <ToggleGroupItem
                    key={value}
                    value={String(value)}
                    aria-label={t("close.size.percent", { value })}
                  >
                    {t("common:percent", { value })}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </>
          )}

          <ModalContentDivider />
          <PerpsTpslSection
            kind="tp"
            sliderMax={getTpslSliderMax("tp", isLong, entryPx, null)}
            {...sectionProps}
          />
          <ModalContentDivider />
          <PerpsTpslSection
            kind="sl"
            sliderMax={getTpslSliderMax(
              "sl",
              isLong,
              entryPx,
              position.liquidationPx,
            )}
            {...sectionProps}
          />
          <ModalContentDivider />

          <Summary>
            <SummaryRow
              label={t("tpsl.positionSize")}
              content={
                <Text
                  fs="p4"
                  fw={500}
                  color={
                    isLong
                      ? getToken("details.values.positive")
                      : getToken("details.values.negative")
                  }
                >
                  {t("tpsl.positionSize.value", {
                    side: t(isLong ? "ticket.long" : "ticket.short"),
                    size: position.size,
                    coin: base,
                  })}
                </Text>
              }
            />
            <SummaryRow
              label={t("tpsl.entryPrice")}
              content={formatPrice(entryPx)}
            />
            <SummaryRow
              label={t("tpsl.markPrice")}
              content={formatPrice(mark || null)}
            />
            <SummaryRow
              label={t("tpsl.unrealizedPnl")}
              content={
                <Text fs="p4" fw={500} color={pnlColor}>
                  {t("common:currency", {
                    value: position.pnl,
                    signDisplay: "exceptZero",
                  })}
                </Text>
              }
            />
            <SummaryRow
              label={t("tpsl.liqPrice")}
              content={
                <Text
                  fs="p4"
                  fw={500}
                  color={getToken("accents.alertAlt.primary")}
                >
                  {formatPrice(position.liquidationPx)}
                </Text>
              }
            />
          </Summary>
        </Stack>
      </ModalBody>
      <ModalFooter>
        <Button
          size="large"
          width="100%"
          disabled={cta !== "review"}
          onClick={() => setDraft({ scope, size: tpslSize, ...next, plan })}
        >
          {getCtaLabel()}
        </Button>
      </ModalFooter>
    </FormProvider>
  )
}
