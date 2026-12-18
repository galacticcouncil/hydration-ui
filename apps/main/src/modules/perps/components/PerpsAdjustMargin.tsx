import {
  AssetInput,
  Button,
  Flex,
  Grid,
  LoadingButton,
  Modal,
  ModalBody,
  ModalFooter,
  Stack,
  Summary,
  SummaryRow,
  ToggleGroup,
  ToggleGroupItem,
  Tooltip,
} from "@galacticcouncil/ui/components"
import { FC, useState } from "react"
import { useTranslation } from "react-i18next"

import { usePerpsAdjustMarginForm } from "@/modules/perps/components/PerpsAdjustMargin.form"
import { PerpsCoinLogo } from "@/modules/perps/components/PerpsCoinLogo"
import { floorTo } from "@/modules/perps/components/PerpsOrderTicket.utils"
import { PerpsPositionModalHeader } from "@/modules/perps/components/PerpsPositionModalHeader"
import { PerpsValueChange } from "@/modules/perps/components/PerpsValueChange"
import {
  PerpsPosition,
  useAllMarkets,
  usePerpsAccount,
} from "@/modules/perps/PerpsPage.data"
import { useUpdateIsolatedMargin } from "@/modules/perps/PerpsPage.orders"
import {
  adjustedLiquidationPrice,
  getAdjustMarginCta,
  marginDelta,
  MarginDirection,
} from "@/modules/perps/utils/adjustMargin"
import { removableMargin } from "@/modules/perps/utils/formulas"
import { useToasts } from "@/states/toasts"

const QUOTE = "USDC"
/** Hyperliquid moves margin in micro-USDC. */
const AMOUNT_PATTERN = /^\d*\.?\d{0,6}$/
/** MAX is floored to cents, so a removable margin that drifts with the mark stays covered. */
const MAX_DECIMALS = 2
const USDC_FORMAT = {
  symbol: QUOTE,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
}

type Props = {
  position: PerpsPosition | null
  onClose: () => void
}

export const PerpsAdjustMargin: FC<Props> = ({ position, onClose }) => (
  <Modal
    variant="auto"
    open={!!position}
    onOpenChange={(open) => !open && onClose()}
  >
    {position && (
      <PerpsAdjustMarginContent
        key={position.coin}
        position={position}
        onClose={onClose}
      />
    )}
  </Modal>
)

/** The adjustment as it was when the review opened; confirming sends exactly this. */
type Draft = {
  direction: MarginDirection
  amount: number
}

type ContentProps = {
  position: PerpsPosition
  onClose: () => void
}

const PerpsAdjustMarginContent: FC<ContentProps> = ({ position, onClose }) => {
  const { t } = useTranslation(["perps", "common"])
  const { coin } = position

  const { markets } = useAllMarkets()
  const market = markets.find((m) => m.type === "perp" && m.symbol === coin)
  const isStrictIsolated = market?.isStrictIsolated ?? false
  const { data: account, isLoading: isAccountLoading } = usePerpsAccount()

  const form = usePerpsAdjustMarginForm()
  const { watch, setValue } = form
  const [direction, amountInput, isMax] = watch([
    "direction",
    "amount",
    "isMax",
  ])

  const [draft, setDraft] = useState<Draft | null>(null)
  const updateMargin = useUpdateIsolatedMargin()
  const { pending, edit } = useToasts()

  const isAdd = direction === "add"
  const available = isAdd
    ? Number(account?.withdrawable ?? 0)
    : removableMargin(position.margin, position.value, position.leverage)

  const amountValue = isMax
    ? String(floorTo(available, MAX_DECIMALS))
    : amountInput
  const amount = Number(amountValue) || 0
  const cta = getAdjustMarginCta(amount, available)

  const liquidationAfter = (delta: number) =>
    adjustedLiquidationPrice({
      isLong: position.isLong,
      size: position.size,
      entryPx: position.entryPx,
      margin: position.margin,
      pnl: position.pnl,
      maxLeverage: market?.maxLeverage ?? 0,
      liquidationPx: position.liquidationPx,
      delta,
    })

  const formatUsdc = (value: number) =>
    t("common:currency", { value, ...USDC_FORMAT })
  const formatPrice = (value: number | null) =>
    value === null ? t("common:notAvailable") : t("common:number", { value })

  const getChange = (delta: number | null) => {
    const liquidationBefore = liquidationAfter(0)

    return {
      margin: (
        <PerpsValueChange
          before={formatUsdc(position.margin)}
          after={
            delta === null ? undefined : formatUsdc(position.margin + delta)
          }
        />
      ),
      liquidation: (
        <PerpsValueChange
          before={formatPrice(liquidationBefore)}
          after={
            delta === null ? undefined : formatPrice(liquidationAfter(delta))
          }
        />
      ),
    }
  }

  const getAmountError = () => {
    if (cta !== "exceedsAvailable") return undefined
    return t(
      isAdd ? "margin.error.insufficient" : "margin.error.exceedsRemovable",
    )
  }

  const getCtaLabel = () => {
    switch (cta) {
      case "enterAmount":
        return t("margin.cta.enterAmount")
      case "exceedsAvailable":
        return getAmountError()
      case "review":
        return t(isAdd ? "margin.cta.add" : "margin.cta.remove")
    }
  }

  const onDirectionChange = (value: string) => {
    if (value !== "add" && value !== "remove") return
    setValue("direction", value)
    setValue("amount", "")
    setValue("isMax", false)
  }

  const onAmountChange = (value: string) => {
    if (!AMOUNT_PATTERN.test(value)) return
    setValue("amount", value)
    setValue("isMax", false)
  }

  const submit = async ({ direction, amount }: Draft) => {
    const toast = { value: amount, coin, ...USDC_FORMAT }
    const id = pending({
      title: t(`toast.adjustMargin.pending.${direction}`, toast),
    })

    try {
      await updateMargin.mutateAsync({
        symbol: coin,
        amount: marginDelta(direction, amount),
      })
    } catch (error) {
      edit(id, {
        variant: "error",
        title: t("toast.adjustMargin.error", {
          error: error instanceof Error ? error.message : String(error),
        }),
      })
      return
    }

    edit(id, {
      variant: "success",
      title: t(`toast.adjustMargin.success.${direction}`, toast),
    })
    onClose()
  }

  const header = (
    <PerpsPositionModalHeader title={t("margin.title")} position={position} />
  )

  if (draft) {
    const change = getChange(marginDelta(draft.direction, draft.amount))
    const isPending = updateMargin.isPending

    return (
      <>
        {header}
        <ModalBody>
          <Summary>
            <SummaryRow
              label={t("margin.amount")}
              content={t("common:currency", {
                value: marginDelta(draft.direction, draft.amount),
                signDisplay: "exceptZero",
                ...USDC_FORMAT,
              })}
            />
            <SummaryRow label={t("margin.margin")} content={change.margin} />
            <SummaryRow
              label={t("margin.liquidation")}
              content={change.liquidation}
            />
          </Summary>
        </ModalBody>
        <ModalFooter>
          <Grid columns="repeat(2, minmax(0, 1fr))" gap="m" width="100%">
            <Button
              variant="secondary"
              size="large"
              disabled={isPending}
              onClick={() => setDraft(null)}
            >
              {t("common:back")}
            </Button>
            <LoadingButton
              size="large"
              isLoading={isPending}
              disabled={isPending}
              onClick={() => submit(draft)}
            >
              {t("common:confirm")}
            </LoadingButton>
          </Grid>
        </ModalFooter>
      </>
    )
  }

  const removeItem = (
    <ToggleGroupItem value="remove" disabled={isStrictIsolated}>
      {t("margin.remove")}
    </ToggleGroupItem>
  )
  const change = getChange(amount > 0 ? marginDelta(direction, amount) : null)

  return (
    <>
      {header}
      <ModalBody>
        <Stack gap="l">
          <ToggleGroup
            type="single"
            fullWidth
            value={direction}
            onValueChange={onDirectionChange}
          >
            <ToggleGroupItem value="add">{t("margin.add")}</ToggleGroupItem>
            {isStrictIsolated ? (
              <Tooltip text={t("margin.remove.unavailable", { coin })} asChild>
                <Flex as="span" flex={1}>
                  {removeItem}
                </Flex>
              </Tooltip>
            ) : (
              removeItem
            )}
          </ToggleGroup>

          <AssetInput
            label={t("margin.amount")}
            asset={{ symbol: QUOTE, icon: <PerpsCoinLogo coin={QUOTE} /> }}
            value={amountValue}
            onChange={onAmountChange}
            balance={{
              label: t("ticket.available"),
              value: formatUsdc(available),
              isLoading: isAdd && isAccountLoading,
              onMax: () => setValue("isMax", true),
              isMaxDisabled: available <= 0,
            }}
            amountError={getAmountError()}
          />

          <Summary>
            <SummaryRow label={t("margin.margin")} content={change.margin} />
            <SummaryRow
              label={t("margin.liquidation")}
              content={change.liquidation}
            />
          </Summary>
        </Stack>
      </ModalBody>
      <ModalFooter>
        <Button
          size="large"
          width="100%"
          disabled={cta !== "review"}
          onClick={() => setDraft({ direction, amount })}
        >
          {getCtaLabel()}
        </Button>
      </ModalFooter>
    </>
  )
}
