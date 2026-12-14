import { SquareArrowOutUpRight, Trash } from "@galacticcouncil/ui/assets/icons"
import {
  Amount,
  Button,
  ExternalLink,
  Flex,
  Grid,
  Icon,
  ModalBody,
  ModalContentDivider,
  ModalHeader,
  Separator,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import Big from "big.js"
import { ReactNode } from "react"
import { useTranslation } from "react-i18next"

import { useBlockTime } from "@/api/chain"
import { DcaOrderStatus } from "@/modules/trade/orders/columns/DcaOrderStatus"
import { FillStatusChip } from "@/modules/trade/orders/columns/LimitOrderStatus"
import { SwapAmount } from "@/modules/trade/orders/columns/SwapAmount"
import { XcTwapStatus } from "@/modules/trade/orders/columns/XcTwapStatus"
import {
  getDcaCompletionPercent,
  getDcaTradeProgress,
  useDcaFundingBalance,
} from "@/modules/trade/orders/lib/dcaProgress"
import {
  DcaOrderData,
  getOrderDestination,
  getXcTwapInfo,
  IntentDcaOrderData,
  OrderStatus,
} from "@/modules/trade/orders/lib/orderData"
import { useLimitFillStatus } from "@/modules/trade/orders/lib/useLimitFillStatus"
import { getOrderExplorerLink } from "@/modules/trade/orders/lib/xcTwap"
import { DcaOrderProgress } from "@/modules/trade/orders/PastExecutions/DcaOrderProgress"
import { XcReturnedAlert } from "@/modules/trade/orders/XcReturnedAlert"
import { XcTwapReceivedAmount } from "@/modules/trade/orders/XcTwapReceivedAmount"
import { XcTwapScanLists } from "@/modules/trade/orders/XcTwapScanLists"
import { XcTwapTermsRows } from "@/modules/trade/orders/XcTwapTermsRows"

type Props = {
  readonly details: DcaOrderData | IntentDcaOrderData
  readonly onTerminate: (() => void) | null
  readonly pastExecutions: ReactNode
  readonly isSpentLoading?: boolean
  readonly isReceivedLoading?: boolean
}

export const DcaOrderDetailsModal = ({
  details,
  onTerminate,
  pastExecutions,
  isSpentLoading = false,
  isReceivedLoading = false,
}: Props) => {
  const { data: blockTimeMs } = useBlockTime()
  const { t } = useTranslation(["common", "trade"])
  const fundingBalance = useDcaFundingBalance(
    details.from,
    details.isOpenBudget,
  )

  const xc = getXcTwapInfo(details)
  const explorerHref = getOrderExplorerLink(details)
  const blocksPeriod = details.blocksPeriod ? Big(details.blocksPeriod) : null

  const limitAmountOut =
    details.limitPrice &&
    details.singleTradeSize &&
    Big(details.limitPrice).gt(0)
      ? Big(details.singleTradeSize).div(details.limitPrice).toString()
      : null

  const { orderRate, marketRate, distancePct, fillable } = useLimitFillStatus({
    from: details.from,
    to: details.to,
    sellAmount: limitAmountOut ? details.singleTradeSize : null,
    receiveAmount: limitAmountOut,
  })

  const spentOrBudgetLabel = details.isOpenBudget
    ? t("spent")
    : `${t("remaining")} / ${t("budget")}`

  const spentOrBudgetValue = details.isOpenBudget
    ? details.fromAmountExecuted
      ? t("currency", {
          value: details.fromAmountExecuted,
          symbol: details.from.symbol,
        })
      : details.from.symbol
    : t("trade:trade.orders.dcaDetail.remainingBudget", {
        remaining:
          details.status === OrderStatus.Completed
            ? "0"
            : (details.fromAmountRemaining ?? details.fromAmountBudget),
        budget: details.fromAmountBudget,
        symbol: details.from.symbol,
      })

  const receivedValue = details.toAmountExecuted
    ? t("currency", {
        value: details.toAmountExecuted,
        symbol: details.to.symbol,
      })
    : details.to.symbol

  const isActive = details.status === OrderStatus.Created
  const progressPercent = isActive
    ? getDcaCompletionPercent({
        sold: details.fromAmountExecuted,
        total: details.fromAmountBudget,
        isOpenBudget: details.isOpenBudget,
        fundingBalance,
      })
    : null
  const tradeProgress = isActive
    ? getDcaTradeProgress({
        sold: details.fromAmountExecuted,
        total: details.fromAmountBudget,
        singleTradeSize: details.singleTradeSize,
        isOpenBudget: details.isOpenBudget,
        fundingBalance,
      })
    : null

  let tradesLabel: string | null = null
  if (tradeProgress !== null && tradeProgress.remaining > 0) {
    tradesLabel = t("trade:trade.orders.dcaDetail.tradesProgress", {
      executed: tradeProgress.executed,
      total: tradeProgress.executed + tradeProgress.remaining,
    })
  } else if (tradeProgress !== null) {
    tradesLabel = t("trade:trade.orders.dcaDetail.tradesCount", {
      count: tradeProgress.executed,
    })
  }

  // ponytail: remaining trades × period, ignores the partial current slot and
  // skipped blocks. Open budgets depend on a wallet balance, so no estimate.
  const estimatedEnd =
    !details.isOpenBudget &&
    tradeProgress &&
    tradeProgress.remaining > 0 &&
    blocksPeriod &&
    blockTimeMs
      ? Date.now() +
        blocksPeriod
          .times(blockTimeMs)
          .times(tradeProgress.remaining)
          .toNumber()
      : null

  return (
    <>
      <ModalHeader
        title={t("trade:trade.orders.dcaDetail.title")}
        align="center"
      />
      <ModalBody scrollable={false}>
        <Flex justify="space-between" align="center" pb="xl">
          <SwapAmount
            fromAmount={
              details.isOpenBudget
                ? details.fromAmountExecuted
                : details.fromAmountBudget
            }
            toAmount={
              details.isOpenBudget ? details.toAmountExecuted : undefined
            }
            from={details.from}
            to={getOrderDestination(details)}
            showLogo
          />
          {details.status &&
            (xc ? (
              <XcTwapStatus
                order={details}
                xc={xc}
                fallback={<DcaOrderStatus status={details.status} />}
                align="end"
              />
            ) : (
              <DcaOrderStatus status={details.status} />
            ))}
        </Flex>
        <ModalContentDivider />
        <Grid columnTemplate="1fr 1px 1fr" gap="xxl" py="xl">
          <Amount
            label={spentOrBudgetLabel}
            value={spentOrBudgetValue}
            isLoading={isSpentLoading}
          />
          <Separator orientation="vertical" />
          {xc ? (
            <XcTwapReceivedAmount xc={xc} />
          ) : (
            <Amount
              label={t("received")}
              value={receivedValue}
              isLoading={isReceivedLoading}
            />
          )}
        </Grid>
        {xc && <XcReturnedAlert order={details} xc={xc} />}
        {xc && <XcTwapTermsRows xc={xc} />}
        <ModalContentDivider />
        <Grid columnTemplate="1fr 1px 1fr" gap="xxl" py="xl">
          {blocksPeriod && (
            <>
              <Amount
                label={t("trade:trade.orders.dcaDetail.blockInterval")}
                value={
                  blockTimeMs !== undefined
                    ? t("trade:trade.orders.dcaDetail.schedulePeriod", {
                        timeframe: blocksPeriod.times(blockTimeMs).toNumber(),
                        count: blocksPeriod.toNumber(),
                      })
                    : "-"
                }
              />
              <Separator orientation="vertical" />
            </>
          )}
          <Amount
            label={t("trade:trade.orders.dcaDetail.singleTradeSize")}
            value={t("currency", {
              value: details.singleTradeSize,
              symbol: details.from.symbol,
            })}
          />
        </Grid>
        {details.limitPrice && !xc && (
          <>
            <ModalContentDivider />
            <Grid columnTemplate="1fr 1px 1fr" gap="xxl" py="xl">
              <Amount
                label={t("trade:trade.orders.dcaDetail.limitPrice")}
                value={
                  orderRate
                    ? t("trade:trade.orders.pricePair", {
                        value: orderRate,
                        leftSymbol: details.to.symbol,
                        rightSymbol: details.from.symbol,
                      })
                    : "-"
                }
              />
              <Separator orientation="vertical" />
              <Amount
                label={t("trade:trade.orders.limit.marketPrice")}
                value={
                  marketRate
                    ? t("trade:trade.orders.pricePair", {
                        value: marketRate,
                        leftSymbol: details.to.symbol,
                        rightSymbol: details.from.symbol,
                      })
                    : "-"
                }
              />
            </Grid>
            {orderRate && isActive && (
              <>
                <ModalContentDivider />
                <Grid columnTemplate="1fr" gap="xxl" py="xl">
                  <Amount
                    label={t("trade:trade.orders.limit.fillsWhen")}
                    value={
                      <Flex align="center" gap="s">
                        <Text
                          fw={500}
                          fs="p4"
                          lh={1}
                          color={getToken("text.high")}
                        >
                          {t("trade:trade.orders.limit.fillsWhenValue", {
                            fromSymbol: details.from.symbol,
                            rate: orderRate,
                            toSymbol: details.to.symbol,
                          })}
                        </Text>
                        {distancePct !== null && (
                          <FillStatusChip
                            distancePct={distancePct}
                            fillable={fillable}
                          />
                        )}
                      </Flex>
                    }
                  />
                </Grid>
              </>
            )}
          </>
        )}
        {estimatedEnd !== null && (
          <>
            <ModalContentDivider />
            <Grid columnTemplate="1fr" gap="xxl" py="xl">
              <Amount
                label={t("trade:trade.orders.dcaDetail.estimatedEnd")}
                value={t("trade:trade.orders.dcaDetail.estimatedEndValue", {
                  value: estimatedEnd,
                })}
              />
            </Grid>
          </>
        )}
        {progressPercent !== null && (
          <>
            <ModalContentDivider />
            <Grid columnTemplate="1fr" gap="xxl" py="xl">
              <DcaOrderProgress
                percent={progressPercent}
                tradesLabel={tradesLabel}
              />
            </Grid>
          </>
        )}
        <ModalContentDivider />
        <Flex justify="space-between" gap="base" pt="l" pb="xl">
          {explorerHref && (
            <Button variant="tertiary" outline asChild>
              <ExternalLink href={explorerHref}>
                <Icon component={SquareArrowOutUpRight} size="xs" />
                <Text fw={500} fs="p6" lh={1.4}>
                  {t("openInExplorer")}
                </Text>
              </ExternalLink>
            </Button>
          )}
          {details.status === OrderStatus.Created && onTerminate && (
            <Button variant="danger" outline onClick={onTerminate}>
              <Icon component={Trash} size="s" />
              {t("trade:trade.cancelOrder.cta")}
            </Button>
          )}
        </Flex>
        {xc ? <XcTwapScanLists order={details} xc={xc} /> : pastExecutions}
      </ModalBody>
    </>
  )
}
