import {
  LoadingButton,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  Summary,
  SummaryRow,
} from "@galacticcouncil/ui/components"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { PerpsReviewHero } from "@/modules/perps/components/PerpsReviewHero"

/** The order as it was when the review opened; confirming sends exactly this. */
export type PerpsOrderDraft = {
  symbol: string
  isBuy: boolean
  isMarket: boolean
  /** Base units, already floored to `szDecimals`. */
  size: string
  /** Empty for a market order. */
  limitPrice: string
  reduceOnly: boolean
  /** Trigger prices, sent with the order as a `normalTpsl` group. */
  tp: string | null
  sl: string | null
  /** USDC */
  value: number
  /** Perps only. */
  margin: { reserved: number; leverage: number; isCross: boolean } | null
}

const SIDES = {
  long: {
    title: "review.title.long",
    label: "ticket.long",
    cta: "ticket.cta.placeLong",
  },
  short: {
    title: "review.title.short",
    label: "ticket.short",
    cta: "ticket.cta.placeShort",
  },
  buy: {
    title: "review.title.buy",
    label: "ticket.buy",
    cta: "ticket.cta.placeBuy",
  },
  sell: {
    title: "review.title.sell",
    label: "ticket.sell",
    cta: "ticket.cta.placeSell",
  },
} as const

type Props = {
  draft: PerpsOrderDraft | null
  isSpot: boolean
  isPending: boolean
  onClose: () => void
  onConfirm: (draft: PerpsOrderDraft) => void
}

export const PerpsOrderReview: FC<Props> = ({
  draft,
  isSpot,
  isPending,
  onClose,
  onConfirm,
}) => (
  <Modal
    variant="popup"
    open={!!draft}
    onOpenChange={(open) => !open && onClose()}
  >
    {draft && (
      <PerpsOrderReviewContent
        draft={draft}
        isSpot={isSpot}
        isPending={isPending}
        onConfirm={() => onConfirm(draft)}
      />
    )}
  </Modal>
)

type ContentProps = {
  draft: PerpsOrderDraft
  isSpot: boolean
  isPending: boolean
  onConfirm: () => void
}

const PerpsOrderReviewContent: FC<ContentProps> = ({
  draft,
  isSpot,
  isPending,
  onConfirm,
}) => {
  const { t } = useTranslation(["perps", "common"])
  const { symbol, isBuy, isMarket, limitPrice, margin } = draft
  const coin = symbol.split("/")[0] ?? symbol

  const getSide = () => {
    if (isSpot) return SIDES[isBuy ? "buy" : "sell"]
    return SIDES[isBuy ? "long" : "short"]
  }
  const side = getSide()

  return (
    <>
      <ModalHeader
        title={t(side.title, { coin })}
        description={t("review.description")}
        align="center"
      />
      <ModalBody>
        <PerpsReviewHero
          label={t("review.label", {
            side: t(side.label),
            type: t(isMarket ? "ticket.type.market" : "ticket.type.limit"),
          })}
          isLong={isBuy}
          coin={symbol}
          isSpot={isSpot}
          amount={Number(draft.size)}
          value={draft.value}
        />
        <Summary>
          {!isMarket && (
            <SummaryRow
              label={t("review.limitPrice")}
              content={t("common:currency", {
                value: Number(limitPrice),
                symbol: "USDC",
              })}
            />
          )}
          {margin && (
            <>
              <SummaryRow
                label={t("review.marginReserved")}
                content={t("common:currency", {
                  value: margin.reserved,
                  symbol: "USDC",
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              />
              <SummaryRow
                label={t("review.marginLeverage")}
                content={t("review.marginLeverage.value", {
                  mode: t(
                    margin.isCross ? "marginMode.cross" : "marginMode.isolated",
                  ),
                  leverage: margin.leverage,
                })}
              />
            </>
          )}
          {draft.tp && (
            <SummaryRow
              label={t("review.takeProfit")}
              content={t("common:currency", {
                value: Number(draft.tp),
                symbol: "USDC",
              })}
            />
          )}
          {draft.sl && (
            <SummaryRow
              label={t("review.stopLoss")}
              content={t("common:currency", {
                value: Number(draft.sl),
                symbol: "USDC",
              })}
            />
          )}
        </Summary>
      </ModalBody>
      <ModalFooter>
        <LoadingButton
          variant={isBuy ? "success" : "danger"}
          size="large"
          width="100%"
          isLoading={isPending}
          disabled={isPending}
          onClick={onConfirm}
        >
          {t(side.cta, { coin })}
        </LoadingButton>
      </ModalFooter>
    </>
  )
}
