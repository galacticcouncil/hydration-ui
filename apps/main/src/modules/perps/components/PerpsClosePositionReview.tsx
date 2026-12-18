import { DEFAULT_MARKET_SLIPPAGE_PCT } from "@galacticcouncil/hyperliquid/config"
import {
  Button,
  Grid,
  LoadingButton,
  ModalBody,
  ModalFooter,
  Summary,
  SummaryRow,
} from "@galacticcouncil/ui/components"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { PerpsOrderFees } from "@/modules/perps/components/PerpsOrderTicketSummary"
import { PerpsReviewHero } from "@/modules/perps/components/PerpsReviewHero"
import { PerpsPosition } from "@/modules/perps/PerpsPage.data"

/** The close as it was when the review opened; confirming sends exactly this. */
export type PerpsCloseDraft = {
  isMarket: boolean
  /** Closes the whole position, whatever its size when confirmed. */
  isFull: boolean
  /** Base units as reviewed: `abs(szi)` for a full close. */
  size: string
  /** Empty for a market close. */
  limitPrice: string
  /** What the close is valued at: the mark, or the limit price. */
  price: number
  /** USDC */
  value: number
  pnl: number
  fees: PerpsOrderFees
}

type Props = {
  position: PerpsPosition
  draft: PerpsCloseDraft
  isPending: boolean
  onBack: () => void
  onConfirm: () => void
}

export const PerpsClosePositionReview: FC<Props> = ({
  position,
  draft,
  isPending,
  onBack,
  onConfirm,
}) => {
  const { t } = useTranslation(["perps", "common"])
  const { coin, isLong } = position
  const size = Number(draft.size)
  const type = t(draft.isMarket ? "ticket.type.market" : "ticket.type.limit")

  return (
    <>
      <ModalBody>
        {/* Closing a long sells and closing a short buys: coloured as that trade. */}
        <PerpsReviewHero
          label={t("close.review.label", {
            side: t(isLong ? "ticket.long" : "ticket.short"),
            type,
          })}
          isLong={!isLong}
          coin={coin}
          amount={size}
          value={draft.value}
        />
        <Summary>
          <SummaryRow label={t("close.review.type")} content={type} />
          <SummaryRow
            label={t("close.review.price")}
            content={t("common:currency", {
              value: draft.price,
              symbol: "USDC",
            })}
          />
          <SummaryRow
            label={t("close.review.size")}
            content={t("common:currency", { value: size, symbol: coin })}
          />
          <SummaryRow
            label={t("close.review.pnl")}
            content={t("common:currency", {
              value: draft.pnl,
              signDisplay: "exceptZero",
            })}
          />
          {draft.isMarket && (
            <SummaryRow
              label={t("ticket.slippage")}
              content={t("common:percent", {
                value: DEFAULT_MARKET_SLIPPAGE_PCT,
              })}
            />
          )}
          <SummaryRow
            label={t("ticket.fees")}
            content={t("common:currency", { value: draft.fees.total })}
            tooltip={t("ticket.fees.breakdown", {
              hyperliquid: draft.fees.hyperliquidRate * 100,
              builder: draft.fees.builderRate * 100,
            })}
          />
        </Summary>
      </ModalBody>
      <ModalFooter>
        <Grid columns="repeat(2, minmax(0, 1fr))" gap="m" width="100%">
          <Button
            variant="secondary"
            size="large"
            disabled={isPending}
            onClick={onBack}
          >
            {t("common:back")}
          </Button>
          <LoadingButton
            size="large"
            isLoading={isPending}
            disabled={isPending}
            onClick={onConfirm}
          >
            {t("common:confirm")}
          </LoadingButton>
        </Grid>
      </ModalFooter>
    </>
  )
}
