import {
  MIN_ORDER_NOTIONAL_USD,
  TENTHS_BPS_PER_PERCENT,
} from "@galacticcouncil/hyperliquid/config"
import {
  AssetInput,
  Button,
  Flex,
  Input,
  Label,
  Modal,
  ModalBody,
  ModalContentDivider,
  ModalFooter,
  Stack,
  Summary,
  SummaryRow,
  Text,
  Toggle,
  ToggleGroup,
  ToggleGroupItem,
  ToggleLabel,
  ToggleRoot,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { FC, useState } from "react"
import { useTranslation } from "react-i18next"

import { HYPERLIQUID } from "@/config/hyperliquid"
import { usePerpsCloseForm } from "@/modules/perps/components/PerpsClosePosition.form"
import {
  PerpsCloseDraft,
  PerpsClosePositionReview,
} from "@/modules/perps/components/PerpsClosePositionReview"
import { PerpsCoinLogo } from "@/modules/perps/components/PerpsCoinLogo"
import {
  floorTo,
  formatSizeInput,
  PRICE_INPUT_PATTERN,
  sizeFromPercent,
  toBaseSize,
} from "@/modules/perps/components/PerpsOrderTicket.utils"
import { PerpsPositionModalHeader } from "@/modules/perps/components/PerpsPositionModalHeader"
import {
  PerpsPosition,
  useAllMarkets,
  useFeeRates,
} from "@/modules/perps/PerpsPage.data"
import { usePlaceOrder } from "@/modules/perps/PerpsPage.orders"
import {
  CLOSE_PERCENTS,
  ClosePercent,
  getCloseCta,
  getCloseOrderSize,
  isFullClose,
} from "@/modules/perps/utils/closePosition"
import { estPnl, sideOf } from "@/modules/perps/utils/formulas"
import { getMarketPair } from "@/modules/perps/utils/pair"
import { useToasts } from "@/states/toasts"

type Props = {
  position: PerpsPosition | null
  onClose: () => void
}

export const PerpsClosePosition: FC<Props> = ({ position, onClose }) => (
  <Modal
    variant="auto"
    open={!!position}
    onOpenChange={(open) => !open && onClose()}
  >
    {position && (
      <PerpsClosePositionContent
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

const PerpsClosePositionContent: FC<ContentProps> = ({ position, onClose }) => {
  const { t } = useTranslation(["perps", "common"])
  const { coin, isLong } = position
  const { base, quote } = getMarketPair(coin)

  const { markets } = useAllMarkets()
  const market = markets.find((m) => m.type === "perp" && m.symbol === coin)
  const szDecimals = market?.szDecimals ?? 0
  const markPx = market?.markPx ?? String(position.markPx ?? "")
  const mark = Number(markPx) || 0
  const feeRates = useFeeRates("perp")

  const form = usePerpsCloseForm()
  const { watch, setValue } = form
  const [limitEnabled, limitPrice, size, sizeUnit, percent] = watch([
    "limitEnabled",
    "limitPrice",
    "size",
    "sizeUnit",
    "percent",
  ])

  const [draft, setDraft] = useState<PerpsCloseDraft | null>(null)
  const placeOrder = usePlaceOrder()
  const { pending, edit } = useToasts()

  const isMarket = !limitEnabled
  const price = isMarket ? mark : Number(limitPrice) || mark
  const isBase = sizeUnit === "base"

  // A selected share is authoritative: in USDC the input is rounded to cents
  // and converting it back would fall just short of the whole position.
  const baseSize =
    percent === 100
      ? position.size
      : floorTo(
          percent
            ? (position.size * percent) / 100
            : toBaseSize(size, sizeUnit, price),
          szDecimals,
        )

  // While a share is selected the input shows it of the live position, which
  // fills elsewhere can shrink while the modal is open.
  const sizeInput = percent
    ? sizeFromPercent(percent, position.size, sizeUnit, price, szDecimals)
    : size

  const cta = getCloseCta({
    size: baseSize,
    positionSize: position.size,
    price,
    isLimit: !isMarket,
    limitPrice: Number(limitPrice) || 0,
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
      case "enterPrice":
        return t("ticket.cta.enterPrice")
      case "exceedsPosition":
      case "minimum":
        return getSizeError()
      case "review":
        return t(isMarket ? "close.cta.market" : "close.cta.limit")
    }
  }

  const onLimitToggle = (enabled: boolean) => {
    setValue("limitEnabled", enabled)
    if (enabled && !limitPrice && market?.midPx) {
      setValue("limitPrice", market.midPx)
    }
  }

  const onSizeChange = (value: string) => {
    setValue("size", value)
    setValue("percent", null)
  }

  const onPercentChange = (value: ClosePercent) => setValue("percent", value)

  const onUnitSwitch = () => {
    const next = isBase ? "quote" : "base"
    setValue("sizeUnit", next)
    setValue("size", formatSizeInput(baseSize, next, price, szDecimals))
  }

  const openReview = () => {
    const value = baseSize * price
    // Hyperliquid charges the taker rate at market and the maker rate on a
    // resting limit; the builder fee rides on every perp order.
    const hyperliquidRate = isMarket ? feeRates.taker : feeRates.maker
    const builderRate = HYPERLIQUID.fee / TENTHS_BPS_PER_PERCENT / 100

    setDraft({
      isMarket,
      isFull: isFullClose(baseSize, position.size),
      size: getCloseOrderSize(baseSize, position.szi, szDecimals),
      limitPrice: isMarket ? "" : limitPrice,
      price,
      value,
      pnl: estPnl(price, position.entryPx, baseSize, sideOf(isLong)),
      fees: {
        total: value * (hyperliquidRate + builderRate),
        hyperliquidRate,
        builderRate,
      },
    })
  }

  const submit = async (close: PerpsCloseDraft) => {
    // A full close takes whatever is open at confirm time, not at review.
    const orderSize = close.isFull
      ? getCloseOrderSize(position.size, position.szi, szDecimals)
      : close.size
    const toast = { size: Number(orderSize), coin: base }
    const id = pending({ title: t("toast.closePosition.pending", toast) })

    try {
      await placeOrder.mutateAsync({
        symbol: coin,
        isBuy: !isLong,
        size: orderSize,
        // A market close is priced off the latest mark, with 3% slippage.
        price: close.isMarket ? markPx : close.limitPrice,
        tif: close.isMarket ? "FrontendMarket" : "Gtc",
        reduceOnly: true,
      })
    } catch (error) {
      edit(id, {
        variant: "error",
        title: t("toast.closePosition.error", {
          error: error instanceof Error ? error.message : String(error),
        }),
      })
      return
    }

    edit(id, {
      variant: "success",
      title: t(
        close.isMarket
          ? "toast.closePosition.success.market"
          : "toast.closePosition.success.limit",
        toast,
      ),
    })
    onClose()
  }

  const header = (
    <PerpsPositionModalHeader
      title={t("close.title", { coin: base })}
      position={position}
    />
  )

  if (draft) {
    return (
      <>
        {header}
        <PerpsClosePositionReview
          position={position}
          draft={draft}
          isPending={placeOrder.isPending}
          onBack={() => setDraft(null)}
          onConfirm={() => submit(draft)}
        />
      </>
    )
  }

  return (
    <>
      {header}
      <ModalBody>
        <Stack gap="l">
          <Flex justify="space-between" align="center" gap="m">
            <Text fs="p4" color={getToken("text.medium")}>
              {t("close.limitPrice")}
            </Text>
            <ToggleRoot>
              <ToggleLabel htmlFor="closeLimitEnabled">
                {t(
                  limitEnabled
                    ? "close.limitPrice.enabled"
                    : "close.limitPrice.disabled",
                )}
              </ToggleLabel>
              <Toggle
                name="closeLimitEnabled"
                checked={limitEnabled}
                onCheckedChange={(checked) => onLimitToggle(!!checked)}
              />
            </ToggleRoot>
          </Flex>

          {limitEnabled && (
            <Stack gap="xs">
              <Label
                htmlFor="closeLimitPrice"
                fs="p5"
                color={getToken("text.medium")}
              >
                {t("ticket.limitPrice", { quote })}
              </Label>
              <Input
                id="closeLimitPrice"
                value={limitPrice}
                placeholder="0"
                inputMode="decimal"
                onChange={(e) => {
                  const value = e.target.value.replace(/,/g, ".")
                  if (PRICE_INPUT_PATTERN.test(value))
                    setValue("limitPrice", value)
                }}
              />
            </Stack>
          )}

          <ModalContentDivider />

          <AssetInput
            label={t("close.size")}
            asset={{
              symbol: isBase ? base : quote,
              icon: <PerpsCoinLogo coin={isBase ? base : quote} />,
            }}
            onAssetClick={price > 0 ? onUnitSwitch : undefined}
            value={sizeInput}
            onChange={onSizeChange}
            displayValue={
              baseSize > 0 &&
              `${t("common:approx.short")} ${t("common:currency", {
                value: isBase ? baseSize * price : baseSize,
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
              if (next) onPercentChange(next)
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

          <Summary>
            <SummaryRow
              label={t("close.remaining")}
              content={t("common:currency", {
                value: Math.max(0, position.size - baseSize),
                symbol: base,
              })}
            />
            <SummaryRow
              label={t("close.unrealizedPnl")}
              content={t("common:currency", {
                value: position.pnl,
                signDisplay: "exceptZero",
              })}
            />
          </Summary>
        </Stack>
      </ModalBody>
      <ModalFooter>
        <Button
          size="large"
          width="100%"
          disabled={cta !== "review"}
          onClick={openReview}
        >
          {getCtaLabel()}
        </Button>
      </ModalFooter>
    </>
  )
}
