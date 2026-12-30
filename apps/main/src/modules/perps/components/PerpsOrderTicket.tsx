import {
  DEFAULT_MARKET_SLIPPAGE_PCT,
  TENTHS_BPS_PER_PERCENT,
} from "@galacticcouncil/hyperliquid/config"
import { getOrderStatuses } from "@galacticcouncil/hyperliquid/order"
import {
  Alert,
  Box,
  Button,
  Flex,
  Grid,
  Icon,
  Stack,
} from "@galacticcouncil/ui/components"
import {
  isEthereumSigner,
  useAccount,
  useWallet,
} from "@galacticcouncil/web3-connect"
import { ArrowDown, ArrowUp } from "lucide-react"
import { FC, useEffect, useState } from "react"
import { FormProvider } from "react-hook-form"
import { useTranslation } from "react-i18next"

import { HYPERLIQUID } from "@/config/hyperliquid"
import { PerpsLeveragePopover } from "@/modules/perps/components/PerpsLeveragePopover"
import { PerpsMarginModeDropdown } from "@/modules/perps/components/PerpsMarginModeDropdown"
import {
  PerpsOrderDraft,
  PerpsOrderReview,
} from "@/modules/perps/components/PerpsOrderReview"
import {
  PerpsOrderForm,
  PerpsOrderType,
} from "@/modules/perps/components/PerpsOrderTicket.form"
import {
  floorTo,
  spotMaxSize,
  toBaseSize,
} from "@/modules/perps/components/PerpsOrderTicket.utils"
import { PerpsOrderTicketCta } from "@/modules/perps/components/PerpsOrderTicketCta"
import { PerpsOrderTicketLimitPrice } from "@/modules/perps/components/PerpsOrderTicketLimitPrice"
import { PerpsOrderTicketReduceOnly } from "@/modules/perps/components/PerpsOrderTicketReduceOnly"
import { PerpsOrderTicketSize } from "@/modules/perps/components/PerpsOrderTicketSize"
import { PerpsOrderTicketSummary } from "@/modules/perps/components/PerpsOrderTicketSummary"
import { PerpsOrderTicketTpsl } from "@/modules/perps/components/PerpsOrderTicketTpsl"
import {
  useActiveAssetData,
  useBuilderApproval,
  useFeeRates,
  useHyperliquidAccount,
  useIsUnifiedMargin,
  useOpenOrders,
  usePerpsAccount,
  useSpotBalances,
  useSpotUsdc,
} from "@/modules/perps/PerpsPage.data"
import { usePlaceOrder } from "@/modules/perps/PerpsPage.orders"
import {
  liquidationPriceAfterOrder,
  marginRequired,
  maxSizeForSide,
  sideOf,
} from "@/modules/perps/utils/formulas"
import { isErrorStatus } from "@/modules/perps/utils/orders"
import { getTicketCta } from "@/modules/perps/utils/ticketCta"
import {
  SFormHeader,
  SHeaderTab,
} from "@/modules/trade/swap/components/FormHeader/FormHeader.styled"
import {
  SSwapFormContainer,
  SwapSectionSeparator,
} from "@/modules/trade/swap/SwapPage.styled"
import { useToasts } from "@/states/toasts"

type Props = {
  /** Owned by the page, so the order outlasts the drawer below xl. */
  form: PerpsOrderForm
  symbol: string
  markPx: string
  /** Mid of the best bid and ask; the limit price's "Mid" sets it. */
  midPx: string
  maxLeverage: number
  /** The market allows isolated margin only. */
  isIsolatedOnly: boolean
  szDecimals: number
  isSpot: boolean
  /** Price clicked in the order book, if any. */
  presetPrice: { px: string } | null
  /** Owned by the page, so the Long / Short bar can preselect a side. */
  isBuy: boolean
  onSideChange: (isBuy: boolean) => void
  /** After an order is accepted; the page closes the drawer below xl. */
  onPlaced?: () => void
}

const ORDER_TYPES: PerpsOrderType[] = ["market", "limit"]

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max)

export const PerpsOrderTicket: FC<Props> = ({
  form,
  symbol,
  markPx,
  midPx,
  maxLeverage,
  isIsolatedOnly,
  szDecimals,
  isSpot,
  presetPrice,
  isBuy,
  onSideChange,
  onPlaced,
}) => {
  const { t } = useTranslation(["perps", "common"])
  const { watch, setValue } = form
  const [
    orderType,
    limitPrice,
    size,
    sizeUnit,
    reduceOnly,
    tpslEnabled,
    tpPrice,
    slPrice,
  ] = watch([
    "orderType",
    "limitPrice",
    "size",
    "sizeUnit",
    "reduceOnly",
    "tpslEnabled",
    "tp",
    "sl",
  ])
  const [draft, setDraft] = useState<PerpsOrderDraft | null>(null)
  const { pending, edit } = useToasts()

  useEffect(() => {
    if (!presetPrice) return
    setValue("orderType", "limit")
    setValue("limitPrice", presetPrice.px)
  }, [presetPrice, setValue])

  const { account: walletAccount } = useAccount()
  const wallet = useWallet()
  const { isApproved, isLoading: isApprovalLoading } = useBuilderApproval()
  const { exists: hasHyperliquidAccount, isLoading: isRoleLoading } =
    useHyperliquidAccount()
  const { data: account, isLoading: isAccountLoading } = usePerpsAccount()
  const { data: active } = useActiveAssetData(symbol, !isSpot)
  const { balances, isLoading: isBalancesLoading } = useSpotBalances()
  const { free: freeSpotUsdc } = useSpotUsdc()
  const { data: openOrders } = useOpenOrders()
  const isUnifiedMargin = useIsUnifiedMargin()
  const feeRates = useFeeRates(isSpot ? "spot" : "perp")
  const placeOrder = usePlaceOrder()

  // Leverage is an account setting per market; the order trades at what is
  // set, clamped to what the market allows. The popover changes it.
  const leverage = clamp(active?.leverage.value ?? 1, 1, maxLeverage)

  const mark = Number(markPx) || 0
  const isMarket = orderType === "market"
  /** What sizes convert at and the order is valued at. */
  const price = isMarket ? mark : Number(limitPrice) || mark

  // Size is denominated in the base asset — KNTQ for KNTQ/USDC.
  const [baseCoin = symbol, quoteCoin = "USDC"] = symbol.split("/")
  const balanceOf = (coin: string) =>
    Number(balances.find((b) => b.coin === coin)?.total ?? 0)
  /** What a spot order can spend: open orders hold the rest. */
  const spendableOf = (coin: string) => {
    const balance = balances.find((b) => b.coin === coin)
    return balance ? Number(balance.total) - Number(balance.hold) : 0
  }

  const position = isSpot
    ? undefined
    : account?.assetPositions.find((p) => p.position.coin === symbol)?.position
  const positionSzi = Number(position?.szi ?? 0)
  const positionSize = Math.abs(positionSzi)
  const hasPosition = positionSize > 0
  /** Hyperliquid refuses a reduce-only order on the position's own side. */
  const getReduceOnlyLock = () => {
    if (!hasPosition) return t("ticket.reduceOnly.noPosition", { coin: symbol })
    if (positionSzi > 0 !== isBuy) return null
    return t("ticket.reduceOnly.sameSide", {
      coin: symbol,
      side: t(isBuy ? "ticket.short" : "ticket.long"),
    })
  }
  const reduceOnlyLock = getReduceOnlyLock()
  const isReduceOnly = reduceOnly && !reduceOnlyLock
  const hasOpenOrders = !!openOrders?.some((order) => order.coin === symbol)
  const isCross = active?.leverage.type !== "isolated"

  const getMarginModeLock = () => {
    if (hasPosition) return t("marginMode.locked.position", { coin: symbol })
    if (hasOpenOrders) return t("marginMode.locked.orders", { coin: symbol })
    return null
  }

  const getMaxSize = () => {
    if (isSpot) {
      return spotMaxSize({
        isBuy,
        isMarket,
        baseBalance: spendableOf(baseCoin),
        quoteBalance: spendableOf(quoteCoin),
        price,
        slippagePct: DEFAULT_MARKET_SLIPPAGE_PCT,
      })
    }
    if (isReduceOnly) return positionSize
    if (!active) return 0

    return maxSizeForSide({
      isLong: isBuy,
      maxTradeSzs: active.maxTradeSzs,
      availableToTrade: active.availableToTrade,
      leverage,
      price,
      fromAvailable: !isMarket,
    })
  }

  const getAvailable = () => {
    if (isSpot) {
      // A buy spends the quote asset, a sell the base asset.
      const coin = isBuy ? quoteCoin : baseCoin
      return { value: spendableOf(coin), symbol: coin }
    }
    if (!active) return null

    return {
      value: Number(active.availableToTrade[isBuy ? 0 : 1]),
      symbol: quoteCoin,
    }
  }

  // Hidden fields don't count: a toggled-off TP/SL keeps its prices for later.
  const hasTpsl = !isSpot && tpslEnabled
  const tp = hasTpsl && Number(tpPrice) > 0 ? tpPrice : null
  const sl = hasTpsl && Number(slPrice) > 0 ? slPrice : null

  const baseSize = floorTo(toBaseSize(size, sizeUnit, price), szDecimals)
  const orderValue = baseSize * price
  const margin = marginRequired(baseSize, price, leverage)

  const getLiquidationPrice = () => {
    if (isSpot || baseSize <= 0 || !account) return null

    return liquidationPriceAfterOrder({
      position,
      side: sideOf(isBuy),
      size: baseSize,
      price,
      leverage,
      maxLeverage,
      // Cross: the whole account backs the order, other markets held fixed.
      cross: isCross
        ? {
            accountValue: Number(account.crossMarginSummary.accountValue),
            maintenanceMargin: Number(account.crossMaintenanceMarginUsed),
          }
        : null,
    })
  }

  // Hyperliquid charges the taker rate on a market order; a resting limit
  // order pays the maker rate. Spot buys carry no builder fee.
  const hyperliquidRate = isMarket ? feeRates.taker : feeRates.maker
  const builderRate =
    isSpot && isBuy ? 0 : HYPERLIQUID.fee / TENTHS_BPS_PER_PERCENT / 100
  const fees = {
    total: orderValue * (hyperliquidRate + builderRate),
    hyperliquidRate,
    builderRate,
  }

  const getBalance = () => {
    if (isSpot) return balances.length
    const perps = Number(account?.marginSummary.accountValue ?? 0)
    // Unified accounts margin perps with their spot USDC, and portfolio margin
    // with what it can still borrow, even when the balance itself is negative.
    return isUnifiedMargin
      ? Math.max(perps, balanceOf(quoteCoin), spendableOf(quoteCoin))
      : perps
  }

  /** USDC a standard account keeps in the balance this market doesn't use. */
  const getTransferable = () => {
    if (isUnifiedMargin) return 0
    const usdc = isSpot ? (account?.withdrawable ?? 0) : freeSpotUsdc
    // Less than a cent is what an earlier transfer rounded off.
    return floorTo(Number(usdc), 2)
  }

  const cta = getTicketCta({
    hasWallet: !!walletAccount,
    isEvm: isEthereumSigner(wallet?.signer),
    isLoading:
      isApprovalLoading ||
      isRoleLoading ||
      isBalancesLoading ||
      isAccountLoading,
    isBuilderApproved: isApproved,
    hasHyperliquidAccount,
    balance: getBalance(),
    transferable: getTransferable(),
    isLimit: !isMarket,
    limitPrice: Number(limitPrice) || 0,
    size: baseSize,
    maxSize: getMaxSize(),
    orderValue,
    isLong: isBuy,
    entry: price,
    tp: tp ? Number(tp) : null,
    sl: sl ? Number(sl) : null,
  })
  // Margin, leverage and the toggles need an EVM account to read or set.
  const showAccountControls =
    !isSpot && cta !== "connectWallet" && cta !== "evmRequired"

  const openReview = () =>
    setDraft({
      symbol,
      isBuy,
      isMarket,
      size: baseSize.toFixed(szDecimals),
      limitPrice: isMarket ? "" : limitPrice,
      reduceOnly: isReduceOnly,
      tp,
      sl,
      value: orderValue,
      // The order trades at the account's leverage, not an unapplied slider value.
      margin:
        isSpot || !active
          ? null
          : {
              reserved: margin,
              leverage,
              isCross,
            },
    })

  const submit = async (order: PerpsOrderDraft) => {
    const getSideLabel = () => {
      if (isSpot) return t(order.isBuy ? "ticket.buy" : "ticket.sell")
      return t(order.isBuy ? "ticket.long" : "ticket.short")
    }
    const toast = {
      side: getSideLabel(),
      size: Number(order.size),
      coin: order.symbol.split("/")[0] ?? order.symbol,
    }

    const id = pending({ title: t("toast.placeOrder.pending", toast) })

    const onPlacedOrder = () => {
      // Side, order type and limit price carry over to the next order.
      setValue("size", "")
      setValue("sizePercent", 0)
      setValue("tp", "")
      setValue("sl", "")
      setDraft(null)
      onPlaced?.()
    }

    try {
      // Awaited rather than mutate callbacks: those are dropped if the drawer
      // unmounts the ticket while the order is in flight.
      await placeOrder.mutateAsync({
        symbol: order.symbol,
        isBuy: order.isBuy,
        size: order.size,
        // A market order is priced off the latest mark, with 3% slippage.
        price: order.isMarket ? markPx : order.limitPrice,
        tif: order.isMarket ? "FrontendMarket" : "Gtc",
        reduceOnly: order.reduceOnly,
        tp: order.tp ?? undefined,
        sl: order.sl ?? undefined,
      })
    } catch (error) {
      // A grouped order reports per order: parent first, then TP and SL. A
      // parent that went through with a rejected child is still a placed order.
      const [parent, ...children] = getOrderStatuses(error) ?? []
      const rejected = children.find(isErrorStatus)
      if (parent && !isErrorStatus(parent) && rejected) {
        edit(id, {
          variant: "warning",
          title: t("toast.placeOrder.tpslRejected", {
            ...toast,
            error: rejected.error,
          }),
        })
        onPlacedOrder()
        return
      }

      edit(id, {
        variant: "error",
        title: t("toast.placeOrder.error", {
          error: error instanceof Error ? error.message : String(error),
        }),
      })
      return
    }

    edit(id, {
      variant: "success",
      title: t("toast.placeOrder.success", toast),
    })
    onPlacedOrder()
  }

  return (
    <FormProvider {...form}>
      <SSwapFormContainer>
        <SFormHeader align="center">
          {ORDER_TYPES.map((type) => (
            <SHeaderTab
              key={type}
              asChild
              data-status={type === orderType ? "active" : "inactive"}
            >
              <button
                type="button"
                aria-pressed={type === orderType}
                onClick={() => setValue("orderType", type)}
              >
                {t(`ticket.type.${type}`)}
              </button>
            </SHeaderTab>
          ))}
        </SFormHeader>
        <SwapSectionSeparator />
        <Stack gap="m" pt="m" pb={showAccountControls ? "base" : "xl"}>
          <Flex gap="s">
            <Button
              size="small"
              variant={isBuy ? "success" : "muted"}
              onClick={() => onSideChange(true)}
              flex={1}
            >
              <Icon component={ArrowUp} />
              {t(isSpot ? "ticket.buy" : "ticket.long")}
            </Button>
            <Button
              size="small"
              variant={isBuy ? "muted" : "danger"}
              onClick={() => onSideChange(false)}
              flex={1}
            >
              <Icon component={ArrowDown} />
              {t(isSpot ? "ticket.sell" : "ticket.short")}
            </Button>
          </Flex>

          {showAccountControls && (
            <>
              <SwapSectionSeparator />
              <Grid columns="repeat(2, minmax(0, 1fr))" gap="s">
                <PerpsMarginModeDropdown
                  coin={symbol}
                  leverage={leverage}
                  isCross={isCross}
                  isIsolatedOnly={isIsolatedOnly}
                  lockReason={getMarginModeLock()}
                  disabled={!active}
                />
                <PerpsLeveragePopover
                  coin={symbol}
                  leverage={leverage}
                  maxLeverage={maxLeverage}
                  isCross={isCross}
                  disabled={!active}
                />
              </Grid>
              <SwapSectionSeparator />
            </>
          )}

          <PerpsOrderTicketSize
            baseCoin={baseCoin}
            quoteCoin={quoteCoin}
            isSpot={isSpot}
            price={price}
            maxSize={getMaxSize()}
            szDecimals={szDecimals}
            available={getAvailable()}
          />

          {!isMarket && (
            <>
              <SwapSectionSeparator />
              <PerpsOrderTicketLimitPrice
                baseCoin={baseCoin}
                quoteCoin={quoteCoin}
                isSpot={isSpot}
                midPx={midPx}
              />
            </>
          )}

          {showAccountControls && (
            <Stack gap="base">
              <SwapSectionSeparator />
              <PerpsOrderTicketReduceOnly lockReason={reduceOnlyLock} />
              <SwapSectionSeparator />
              <PerpsOrderTicketTpsl
                isLong={isBuy}
                entry={price}
                quoteCoin={quoteCoin}
              />
            </Stack>
          )}
        </Stack>
        {cta === "evmRequired" && (
          <>
            <SwapSectionSeparator />
            <Box py="l">
              <Alert variant="info" description={t("evmRequired")} />
            </Box>
          </>
        )}
        <SwapSectionSeparator />
        <Box py="l">
          <PerpsOrderTicketCta
            cta={cta}
            isBuy={isBuy}
            isSpot={isSpot}
            coin={baseCoin}
            isPending={placeOrder.isPending}
            onPlace={openReview}
          />
        </Box>
        <PerpsOrderTicketSummary
          isSpot={isSpot}
          isMarket={isMarket}
          orderValue={orderValue}
          liquidationPrice={getLiquidationPrice()}
          isLiquidationUnavailable={isUnifiedMargin}
          marginRequired={margin}
          fees={fees}
        />
      </SSwapFormContainer>
      <PerpsOrderReview
        draft={draft}
        isSpot={isSpot}
        isPending={placeOrder.isPending}
        onClose={() => setDraft(null)}
        onConfirm={submit}
      />
    </FormProvider>
  )
}
