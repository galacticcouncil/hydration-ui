import {
  Button,
  Flex,
  Grid,
  LoadingButton,
  ModalBody,
  ModalContentDivider,
  ModalFooter,
  Stack,
  Summary,
  SummaryRow,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { FC, Fragment } from "react"
import { useTranslation } from "react-i18next"

import {
  TPSL_ACCENTS,
  TPSL_TITLE_KEYS,
} from "@/modules/perps/components/PerpsTpslSection"
import { PerpsPosition } from "@/modules/perps/PerpsPage.data"
import { estPnl, sideOf } from "@/modules/perps/utils/formulas"
import { getMarketPair } from "@/modules/perps/utils/pair"
import { PositionTpsl } from "@/modules/perps/utils/positionTpsl"
import {
  TPSL_KINDS,
  TpslKind,
  TpslPlan,
  TpslScope,
  TpslTrigger,
} from "@/modules/perps/utils/tpsl"

/** The TP/SL as it was when the review opened; confirming sends exactly this. */
export type PerpsTpslDraft = Record<TpslKind, TpslTrigger | null> & {
  scope: TpslScope
  /** Base units the TP/SL closes: the position, or the partial size. */
  size: number
  plan: TpslPlan
}

type Props = {
  position: PerpsPosition
  /** The whole-position TP/SL the modal opened with. */
  existing: PositionTpsl
  draft: PerpsTpslDraft
  isPending: boolean
  onBack: () => void
  onConfirm: () => void
}

export const PerpsTpslReview: FC<Props> = ({
  position,
  existing,
  draft,
  isPending,
  onBack,
  onConfirm,
}) => {
  const { t } = useTranslation(["perps", "common"])
  const { base } = getMarketPair(position.coin)
  const { plan } = draft
  const isEntire = draft.scope === "entire"

  const formatPrice = (value: string) =>
    t("common:number", { value: Number(value) })

  const getStatus = (kind: TpslKind) => {
    const old = isEntire ? existing[kind] : null
    if (!old) return null
    if (!plan.place[kind] && !plan.cancel.some((c) => c.kind === kind))
      return t("tpsl.review.unchanged")
    const price = formatPrice(old.triggerPx)
    return draft[kind]
      ? t("tpsl.review.replaces", { price })
      : t("tpsl.review.cancels", { price })
  }

  const sides = TPSL_KINDS.filter(
    (kind) => draft[kind] || plan.cancel.some((c) => c.kind === kind),
  )

  return (
    <>
      <ModalBody>
        <Stack gap="l">
          <Summary>
            <SummaryRow
              label={t("tpsl.review.scope")}
              content={
                isEntire
                  ? t("tpsl.entire")
                  : t("tpsl.review.partial", { size: draft.size, coin: base })
              }
            />
          </Summary>

          {sides.map((kind) => {
            const trigger = draft[kind]
            const status = getStatus(kind)
            const exit = trigger && Number(trigger.limitPx ?? trigger.triggerPx)
            const pnl = exit
              ? estPnl(
                  exit,
                  position.entryPx,
                  draft.size,
                  sideOf(position.isLong),
                )
              : null

            return (
              <Fragment key={kind}>
                <ModalContentDivider />
                <Stack gap="m">
                  <Flex justify="space-between" align="center" gap="m">
                    <Text fs="p3" fw={500} color={TPSL_ACCENTS[kind]}>
                      {t(TPSL_TITLE_KEYS[kind])}
                    </Text>
                    {status && (
                      <Text fs="p5" color={getToken("text.medium")}>
                        {status}
                      </Text>
                    )}
                  </Flex>
                  {trigger && (
                    <Summary>
                      <SummaryRow
                        label={t("tpsl.trigger")}
                        content={formatPrice(trigger.triggerPx)}
                      />
                      <SummaryRow
                        label={t("tpsl.limit")}
                        content={
                          trigger.limitPx
                            ? formatPrice(trigger.limitPx)
                            : t("tpsl.limit.market")
                        }
                      />
                      {pnl !== null && (
                        <SummaryRow
                          label={t("tpsl.estPnl")}
                          content={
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
                          }
                        />
                      )}
                    </Summary>
                  )}
                </Stack>
              </Fragment>
            )
          })}
        </Stack>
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
