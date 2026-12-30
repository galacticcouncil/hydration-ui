import { describe, expect, it } from "vitest"

import {
  getTicketCta,
  isTpslValid,
  TicketCtaInput,
} from "@/modules/perps/utils/ticketCta"

const ready: TicketCtaInput = {
  hasWallet: true,
  isEvm: true,
  isLoading: false,
  isBuilderApproved: true,
  hasHyperliquidAccount: true,
  balance: 1000,
  transferable: 0,
  isLimit: false,
  limitPrice: 0,
  size: 0.01,
  maxSize: 1,
  orderValue: 600,
  isLong: true,
  entry: 60000,
}

describe("getTicketCta", () => {
  it("places a valid order", () => {
    expect(getTicketCta(ready)).toBe("place")
  })

  it("asks to connect a wallet first, ahead of everything else", () => {
    expect(
      getTicketCta({ ...ready, hasWallet: false, isEvm: false, size: 0 }),
    ).toBe("connectWallet")
  })

  it("requires an EVM account", () => {
    expect(getTicketCta({ ...ready, isEvm: false })).toBe("evmRequired")
  })

  it("waits for account data before picking a step", () => {
    expect(
      getTicketCta({ ...ready, isLoading: true, isBuilderApproved: false }),
    ).toBe("loading")
  })

  it("enables trading when the builder fee isn't approved", () => {
    expect(getTicketCta({ ...ready, isBuilderApproved: false })).toBe(
      "enableTrading",
    )
  })

  it("enables trading even with a zero balance once the account exists", () => {
    expect(
      getTicketCta({ ...ready, isBuilderApproved: false, balance: 0 }),
    ).toBe("enableTrading")
  })

  it("sends a missing Hyperliquid account to Deposit instead of approval", () => {
    expect(
      getTicketCta({
        ...ready,
        isBuilderApproved: false,
        hasHyperliquidAccount: false,
        balance: 0,
      }),
    ).toBe("deposit")
  })

  it("asks for a deposit when the balance is 0", () => {
    expect(getTicketCta({ ...ready, balance: 0 })).toBe("deposit")
  })

  it("offers a transfer when the USDC is in the other balance", () => {
    expect(getTicketCta({ ...ready, balance: 0, transferable: 50 })).toBe(
      "transfer",
    )
    expect(getTicketCta({ ...ready, transferable: 50 })).toBe("place")
  })

  it("asks for a limit price on a limit order without one", () => {
    expect(getTicketCta({ ...ready, isLimit: true, limitPrice: 0 })).toBe(
      "enterPrice",
    )
    expect(getTicketCta({ ...ready, isLimit: true, limitPrice: 59000 })).toBe(
      "place",
    )
  })

  it("asks for a size", () => {
    expect(getTicketCta({ ...ready, size: 0, orderValue: 0 })).toBe("enterSize")
  })

  it("enforces the $10 minimum", () => {
    expect(getTicketCta({ ...ready, orderValue: 9.99 })).toBe("minimum")
    expect(getTicketCta({ ...ready, orderValue: 10 })).toBe("place")
  })

  it("rejects a size over the max", () => {
    expect(getTicketCta({ ...ready, size: 1.01 })).toBe("insufficientMargin")
    expect(getTicketCta({ ...ready, size: 1 })).toBe("place")
  })

  it("rejects an invalid TP/SL", () => {
    expect(getTicketCta({ ...ready, tp: 59000 })).toBe("invalidTpsl")
  })

  it("puts insufficient margin ahead of an invalid TP/SL", () => {
    expect(getTicketCta({ ...ready, size: 2, tp: 59000 })).toBe(
      "insufficientMargin",
    )
  })
})

describe("isTpslValid", () => {
  it("accepts no TP/SL", () => {
    expect(isTpslValid({ isLong: true, entry: 100 })).toBe(true)
    expect(isTpslValid({ isLong: true, entry: 100, tp: null, sl: 0 })).toBe(
      true,
    )
  })

  it("needs TP above and SL below entry for a long", () => {
    expect(isTpslValid({ isLong: true, entry: 100, tp: 110, sl: 90 })).toBe(
      true,
    )
    expect(isTpslValid({ isLong: true, entry: 100, tp: 90 })).toBe(false)
    expect(isTpslValid({ isLong: true, entry: 100, sl: 110 })).toBe(false)
    expect(isTpslValid({ isLong: true, entry: 100, tp: 100 })).toBe(false)
  })

  it("needs TP below and SL above entry for a short", () => {
    expect(isTpslValid({ isLong: false, entry: 100, tp: 90, sl: 110 })).toBe(
      true,
    )
    expect(isTpslValid({ isLong: false, entry: 100, tp: 110 })).toBe(false)
    expect(isTpslValid({ isLong: false, entry: 100, sl: 90 })).toBe(false)
  })
})
