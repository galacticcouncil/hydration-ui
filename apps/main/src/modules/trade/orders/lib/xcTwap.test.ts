import { hexToBytes } from "viem"
import { describe, expect, it } from "vitest"

import {
  getXcOrderTxLink,
  getXcPayoutAmount,
  getXcPayoutTxLink,
  getXcTwapAveragePrice,
  getXcTwapReceived,
  xcTwapOf,
} from "@/modules/trade/orders/lib/xcTwap"
import {
  dcaIntent,
  DISPATCHER,
  forward,
  SWAP_FORWARD_DATA,
  swapIntent,
} from "@/modules/trade/orders/lib/xcTwap.fixture"

describe("xcTwapOf", () => {
  it("decodes the forward of a live xc TWAP", () => {
    const result = xcTwapOf(dcaIntent(forward()))

    expect(result).not.toBeNull()
    expect(result?.authPath.startsWith("0x3a6dae64")).toBe(true)
    expect(result?.depositAddress.toLowerCase()).toBe(
      "0x0221a7568a88c46b619a439399ae60fed55cff23",
    )
    expect(result?.maxRelayFee).toBe(154983487432464n)
    expect(result?.terms.recipient).toBe("t1RPpso7PVchSGWpGXEmcUHRDuTEux1tkvE")
    expect(result?.terms.destinationAsset).toBe("nep141:zec.omft.near")
    expect(result?.terms.minDelivery).toBe(450000n)
    expect(result?.terms.owner.toLowerCase()).toBe(
      "0x26f5c2370e563e9f4dda435f03a63d7c109d8d04",
    )
  })

  it("matches the dispatcher case-insensitively", () => {
    expect(
      xcTwapOf(dcaIntent(forward(DISPATCHER.toUpperCase()))),
    ).not.toBeNull()
  })

  it("classes a forwarded DCA as a TWAP", () => {
    expect(xcTwapOf(dcaIntent(forward()))?.kind).toBe("twap")
  })

  it("decodes the forward of a live xc swap", () => {
    const result = xcTwapOf(
      swapIntent(forward(DISPATCHER, hexToBytes(SWAP_FORWARD_DATA))),
    )

    expect(result?.kind).toBe("swap")
    expect(result?.authPath).toBe(
      "0xcddd98487cfbe7a7e95c52a9cef24da89af11130a7b887df31b804d59a6fb4ef",
    )
    expect(result?.depositAddress.toLowerCase()).toBe(
      "0xbb90de6070f7ca255b6fa7de671942e575308211",
    )
    expect(result?.terms.destinationAsset).toBe("nep141:zec.omft.near")
    expect(result?.terms.recipient).toBe("t1RPpso7PVchSGWpGXEmcUHRDuTEux1tkvE")
  })

  it("ignores a Swap without a forward", () => {
    expect(xcTwapOf(swapIntent(undefined))).toBeNull()
  })

  it("ignores a Swap forwarded to another contract", () => {
    expect(
      xcTwapOf(
        swapIntent(forward("0x1111111111111111111111111111111111111111")),
      ),
    ).toBeNull()
  })

  it("ignores a DCA without a forward", () => {
    expect(xcTwapOf(dcaIntent(undefined))).toBeNull()
  })

  it("ignores a forward to another contract", () => {
    expect(
      xcTwapOf(
        dcaIntent(forward("0x1111111111111111111111111111111111111111")),
      ),
    ).toBeNull()
  })

  it("ignores garbage forward data", () => {
    expect(
      xcTwapOf(dcaIntent(forward(DISPATCHER, new Uint8Array([1, 2, 3])))),
    ).toBeNull()
  })
})

const ZEC_LEDGER = "nep141:zec.omft.near"
const BTC_LEDGER = "nep141:nbtc.bridge.near"
const NEAR_LEDGER = "nep141:wrap.near"
const ZEC = { symbol: "ZEC", decimals: 8 }
const NEAR_SIGNED = { txHash: "Kew66WeYdg5Vejq2nZR2KLwMF8Mjm7m7SGNGAcV8Jak" }

describe("getXcOrderTxLink", () => {
  it("links the published Hydration extrinsic", () => {
    expect(
      getXcOrderTxLink({
        published: { txHash: "0x91b2…-20", extrinsic: "17193876-2" },
      }),
    ).toMatch(/\/extrinsic\/17193876-2$/)
  })

  it("is null without a published extrinsic", () => {
    expect(getXcOrderTxLink({ published: null })).toBeNull()
    expect(
      getXcOrderTxLink({ published: { txHash: "0x1", extrinsic: null } }),
    ).toBeNull()
    expect(
      getXcOrderTxLink({ published: { txHash: "0x1", extrinsic: "junk" } }),
    ).toBeNull()
  })
})

describe("getXcPayoutTxLink", () => {
  const delivered = {
    state: "delivered" as const,
    dest_tx: "46df6ca6",
    signed: NEAR_SIGNED,
  }

  it("links ZEC payouts to 3xpl", () => {
    expect(getXcPayoutTxLink(ZEC_LEDGER, delivered)).toBe(
      "https://3xpl.com/zcash/transaction/46df6ca6",
    )
  })

  it("links BTC payouts to blockchair", () => {
    expect(getXcPayoutTxLink(BTC_LEDGER, delivered)).toBe(
      "https://blockchair.com/bitcoin/transaction/46df6ca6",
    )
  })

  it("links NEAR payouts to nearblocks", () => {
    expect(getXcPayoutTxLink(NEAR_LEDGER, delivered)).toBe(
      `https://nearblocks.io/txns/${NEAR_SIGNED.txHash}`,
    )
  })

  it("falls back to the NEAR tx until the destination tx exists, and for refunds", () => {
    expect(getXcPayoutTxLink(ZEC_LEDGER, { ...delivered, dest_tx: null })).toBe(
      `https://nearblocks.io/txns/${NEAR_SIGNED.txHash}`,
    )
    expect(
      getXcPayoutTxLink(ZEC_LEDGER, { ...delivered, state: "refunded" }),
    ).toBe(`https://nearblocks.io/txns/${NEAR_SIGNED.txHash}`)
  })

  it("is null with no tx at all", () => {
    expect(
      getXcPayoutTxLink(ZEC_LEDGER, {
        ...delivered,
        dest_tx: null,
        signed: null,
      }),
    ).toBeNull()
  })
})

describe("getXcPayoutAmount", () => {
  it("prefers the net dest_amount", () => {
    expect(
      getXcPayoutAmount(
        { state: "delivered", amount: "514493", dest_amount: "442493" },
        ZEC,
      ),
    ).toEqual({ value: "0.00442493", symbol: "ZEC" })
  })

  it("uses the gross amount until confirmed", () => {
    expect(
      getXcPayoutAmount(
        { state: "delivered", amount: "514493", dest_amount: null },
        ZEC,
      ),
    ).toEqual({ value: "0.00514493", symbol: "ZEC" })
  })

  it("shows refunds in ETH, even without a destination", () => {
    expect(
      getXcPayoutAmount(
        { state: "refunded", amount: "2000000000000000", dest_amount: null },
        null,
      ),
    ).toEqual({ value: "0.002", symbol: "ETH" })
  })

  it("is null for a delivery without a destination", () => {
    expect(
      getXcPayoutAmount(
        { state: "delivered", amount: "1", dest_amount: "1" },
        null,
      ),
    ).toBeNull()
  })
})

// Scan's trade 0xc4ba047a… with its BTC payout in transit
const BTC_IN_TRANSIT = {
  trade: { destination_asset: BTC_LEDGER, received: "0", held: "0" },
  payouts: [
    {
      state: "delivered" as const,
      amount: "8636",
      dest_amount: "7411",
      dest_at: null,
    },
  ],
}

describe("getXcTwapReceived", () => {
  const trade = { destination_asset: ZEC_LEDGER, received: "1500000" }

  it("adds held to received in destination units", () => {
    expect(
      getXcTwapReceived(
        { trade: { ...trade, held: "500000" }, payouts: [] },
        8,
      ),
    ).toBe("0.02")
    expect(
      getXcTwapReceived({ trade: { ...trade, held: null }, payouts: [] }, 8),
    ).toBe("0.015")
  })

  it("counts a payout in transit, gross until its net amount is known", () => {
    const { trade, payouts } = BTC_IN_TRANSIT

    expect(Number(getXcTwapReceived(BTC_IN_TRANSIT, 8))).toBe(0.00007411)
    expect(
      Number(
        getXcTwapReceived(
          { trade, payouts: payouts.map((p) => ({ ...p, dest_amount: null })) },
          8,
        ),
      ),
    ).toBe(0.00008636)
  })

  it("does not count a recorded payout twice", () => {
    expect(
      Number(
        getXcTwapReceived(
          {
            trade: { ...BTC_IN_TRANSIT.trade, received: "7411" },
            payouts: BTC_IN_TRANSIT.payouts.map((payout) => ({
              ...payout,
              dest_at: "1796058900000",
            })),
          },
          8,
        ),
      ),
    ).toBe(0.00007411)
  })

  it("does not count a NEAR payout twice", () => {
    const amount = "586287533956944424778760"

    expect(
      getXcTwapReceived(
        {
          trade: {
            destination_asset: NEAR_LEDGER,
            received: amount,
            held: "0",
          },
          payouts: [
            { state: "delivered", amount, dest_amount: null, dest_at: null },
          ],
        },
        24,
      ),
    ).toBe("0.58628753395694442478")
  })

  it("ignores refunds, and is null when nothing is bought", () => {
    expect(
      getXcTwapReceived(
        {
          trade: BTC_IN_TRANSIT.trade,
          payouts: [
            {
              state: "refunded",
              amount: "2000000000000000",
              dest_amount: null,
              dest_at: null,
            },
          ],
        },
        8,
      ),
    ).toBeNull()
  })
})

describe("getXcTwapAveragePrice", () => {
  const swapped = { state: "swapped" as const, amount_in: "900000000000000" }
  const detail = {
    ...BTC_IN_TRANSIT,
    trade: { ...BTC_IN_TRANSIT.trade, status: "pending" as const },
    orders: [swapped],
  }
  const price = (input: Parameters<typeof getXcTwapAveragePrice>[0]) =>
    getXcTwapAveragePrice(input, 12, 8)

  it("divides what the swapped orders sold by what they bought", () => {
    expect(Number(price(detail))).toBeCloseTo(12144110.1, 1)
  })

  it("ignores orders that have not swapped yet", () => {
    expect(
      price({
        ...detail,
        orders: [
          swapped,
          { ...swapped, state: "published" },
          { ...swapped, state: "forwarded" },
        ],
      }),
    ).toBe(price(detail))
  })

  it("counts an order swapped together with a later one", () => {
    expect(
      Number(
        price({
          ...detail,
          trade: { ...detail.trade, status: "completed" },
          orders: [{ ...swapped, state: "forwarded" }, swapped],
        }),
      ),
    ).toBeCloseTo(2 * Number(price(detail)), 1)
  })

  it("is null when a side is unknown", () => {
    expect(
      price({ ...detail, trade: { ...detail.trade, held: null } }),
    ).toBeNull()
    expect(
      price({ ...detail, orders: [{ ...swapped, amount_in: null }] }),
    ).toBeNull()
  })

  it("is null after a refund, or before anything is bought", () => {
    expect(
      price({
        ...detail,
        payouts: [
          ...detail.payouts,
          { ...detail.payouts[0]!, state: "refunded" },
        ],
      }),
    ).toBeNull()
    expect(price({ ...detail, payouts: [] })).toBeNull()
  })
})
