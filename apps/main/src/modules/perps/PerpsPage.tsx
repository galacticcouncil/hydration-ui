import {
  Alert,
  Button,
  Drawer,
  DrawerBody,
  Grid,
  Stack,
} from "@galacticcouncil/ui/components"
import { useBreakpoints } from "@galacticcouncil/ui/theme"
import {
  isEthereumSigner,
  useAccount,
  useWallet,
} from "@galacticcouncil/web3-connect"
import { useNavigate, useSearch } from "@tanstack/react-router"
import { useCallback, useState } from "react"
import { useTranslation } from "react-i18next"

import { PerpsBottomPanel } from "@/modules/perps/components/PerpsBottomPanel"
import { PerpsChartBookCard } from "@/modules/perps/components/PerpsChartBookCard"
import { PerpsConnectionFooter } from "@/modules/perps/components/PerpsConnectionFooter"
import { PerpsMarketHeader } from "@/modules/perps/components/PerpsMarketHeader"
import { PerpsMarketSelect } from "@/modules/perps/components/PerpsMarketSelect"
import { PerpsOrderTicket } from "@/modules/perps/components/PerpsOrderTicket"
import { usePerpsOrderForm } from "@/modules/perps/components/PerpsOrderTicket.form"
import {
  PerpsMarket,
  useAccountStreams,
  useAllMarkets,
  useMarketStreams,
} from "@/modules/perps/PerpsPage.data"
import {
  PERPS_TICKET_WIDTH,
  SPerpsPage,
  STicketColumn,
  STradeBar,
} from "@/modules/perps/PerpsPage.styled"

const DEFAULT_MARKET = "BTC"

export const PerpsPage = () => {
  const { t } = useTranslation("perps")
  const wallet = useWallet()
  const { account } = useAccount()
  const { gte } = useBreakpoints()
  const [isSelectOpen, setIsSelectOpen] = useState(false)
  // Owned here so the Long / Short bar, the ticket and the book share it.
  const [isBuy, setIsBuy] = useState(true)
  const [isTicketOpen, setIsTicketOpen] = useState(false)
  const navigate = useNavigate()
  const { market: marketParam } = useSearch({ from: "/trade/perps" })
  // Clicking a book level pre-fills the ticket's limit price. An object, so
  // clicking the same level again still re-applies it.
  const [presetPrice, setPresetPrice] = useState<{ px: string } | null>(null)

  useMarketStreams()
  const { markets, isLoading } = useAllMarkets()
  const requested = marketParam ?? DEFAULT_MARKET
  // Until the market list loads, trust the URL; afterwards an unknown symbol
  // falls back to BTC.
  const isKnown = isLoading || markets.some((m) => m.symbol === requested)
  const symbol = isKnown ? requested : DEFAULT_MARKET
  const market = markets.find((m) => m.symbol === symbol)
  const isSpot = market?.type === "spot"
  useAccountStreams(isSpot ? "" : symbol)
  const orderForm = usePerpsOrderForm(symbol)

  /**
   * Hyperliquid authenticates by recovering an ECDSA signer, so a Substrate
   * account cannot trade there. Its "EVM address" is the first 20 bytes of the
   * sr25519 public key — a real address on Hydration's EVM, but one no key can
   * ever sign for. Showing that account here would be actively misleading.
   */
  const canTrade = isEthereumSigner(wallet?.signer)

  // From xl the ticket is a sticky column; below it, a drawer behind the bar.
  const isTicketInline = gte("xl")
  const hasTradeBar = !isTicketInline

  // Rendered for everyone: the CTA ladder says what's missing.
  const ticket = (
    <PerpsOrderTicket
      form={orderForm}
      symbol={symbol}
      markPx={market?.markPx ?? "0"}
      maxLeverage={market?.maxLeverage ?? 1}
      isIsolatedOnly={market?.isIsolatedOnly ?? false}
      szDecimals={market?.szDecimals ?? 0}
      isSpot={isSpot}
      presetPrice={presetPrice}
      isBuy={isBuy}
      onSideChange={setIsBuy}
      onPlaced={() => onTicketOpenChange(false)}
    />
  )

  // Stable, so the panel's table columns aren't rebuilt (and every cell
  // remounted) on each price tick.
  const selectMarket = useCallback(
    (selected: string) =>
      navigate({
        to: ".",
        search: (search) => ({ ...search, market: selected }),
      }),
    [navigate],
  )

  const openTicket = (buy: boolean) => {
    setIsBuy(buy)
    setIsTicketOpen(true)
  }

  const onPriceSelect = (px: string) => {
    setPresetPrice({ px })
    // Below xl the ticket lives in the drawer, opened on the last-picked side.
    if (hasTradeBar) setIsTicketOpen(true)
  }

  const onTicketOpenChange = (open: boolean) => {
    setIsTicketOpen(open)
    // The drawer remounts the ticket, so a consumed price would re-apply.
    if (!open) setPresetPrice(null)
  }

  return (
    <SPerpsPage gap="l" data-trade-bar={hasTradeBar || undefined}>
      {account && !canTrade && (
        <Alert
          variant="info"
          title={t("evmRequired.title")}
          description={t("evmRequired.description")}
        />
      )}

      <Grid
        columns={
          isTicketInline
            ? `minmax(0, 1fr) ${PERPS_TICKET_WIDTH}`
            : "minmax(0, 1fr)"
        }
        gap="l"
        align="start"
      >
        <Stack gap="l" minWidth={0}>
          <PerpsMarketSelect
            open={isSelectOpen}
            onOpenChange={setIsSelectOpen}
            onSelect={(selected: PerpsMarket) => selectMarket(selected.symbol)}
          >
            <PerpsMarketHeader
              market={market}
              isSpot={isSpot}
              isSelectOpen={isSelectOpen}
              onToggleSelect={() => setIsSelectOpen((open) => !open)}
            />
          </PerpsMarketSelect>

          <PerpsChartBookCard
            symbol={symbol}
            coin={market?.wire ?? symbol}
            onPriceSelect={onPriceSelect}
          />

          <PerpsBottomPanel onMarketSelect={selectMarket} />
        </Stack>

        {isTicketInline && <STicketColumn>{ticket}</STicketColumn>}
      </Grid>

      <PerpsConnectionFooter />

      {hasTradeBar && (
        <>
          <STradeBar gap="s" align="center">
            <Button variant="success" flex={1} onClick={() => openTicket(true)}>
              {t(isSpot ? "ticket.buy" : "ticket.long")}
            </Button>
            <Button variant="danger" flex={1} onClick={() => openTicket(false)}>
              {t(isSpot ? "ticket.sell" : "ticket.short")}
            </Button>
          </STradeBar>

          <Drawer
            open={isTicketOpen}
            onOpenChange={onTicketOpenChange}
            title={t(isSpot ? "ticket.title.spot" : "ticket.title", {
              symbol,
            })}
          >
            <DrawerBody>{ticket}</DrawerBody>
          </Drawer>
        </>
      )}
    </SPerpsPage>
  )
}
