import { describe, expect, it, vi } from "vitest"

import { xcScanTradeDetailSchema } from "@/api/xcIntents"
import { getXcTwapStatus } from "@/modules/trade/orders/lib/xcTwapStatus"

vi.mock("@/providers/rpcProvider", () => ({}))

describe("getXcTwapStatus", () => {
  it.each([
    ["notIndexed", true, null, "waitingFirstOrder"],
    ["notIndexed", false, null, "unavailable"],
    ["pending", true, "0", "active"],
    ["pending", true, "500", "active"],
    ["pending", false, "500", "payingOut"],
    ["pending", false, "0", "unavailable"],
    ["pending", false, null, "unavailable"],
    ["closing", true, "500", "cancelling"],
    ["closing", false, null, "cancelling"],
    ["completed", false, "0", "completed"],
    ["closed", false, "0", "closed"],
    ["expired", true, "0", "expired"],
    ["failed", true, null, "unavailable"],
    ["failed", false, "500", "unavailable"],
    ["unknown", true, "500", "unavailable"],
  ] as const)(
    "%s, live %s, held %s → %s",
    (scanStatus, intentLive, held, expected) => {
      expect(
        getXcTwapStatus({
          kind: "twap",
          scanStatus,
          intentLive,
          intentCompleted: false,
          held,
        }),
      ).toBe(expected)
    },
  )

  it("says a live swap waits for its fill, not its first order", () => {
    expect(
      getXcTwapStatus({
        kind: "swap",
        scanStatus: "notIndexed",
        intentLive: true,
        intentCompleted: false,
        held: null,
      }),
    ).toBe("waitingFill")
  })

  it("says a filled order is paying out while it bridges", () => {
    expect(
      getXcTwapStatus({
        kind: "swap",
        scanStatus: "pending",
        intentLive: false,
        intentCompleted: true,
        held: "0",
      }),
    ).toBe("payingOut")
  })
})

describe("xcScanTradeDetailSchema", () => {
  // Shape of a scan v2 `closed` trade: 1 of 3 orders swapped, rest refunded
  const closedTrade = (status: string) => ({
    trade: {
      auth_path: "0xaa",
      terms: "0xbb",
      status,
      owner: "0x0221a7568a88c46b619a439399ae60fed55cff23",
      recipient: "t1RPpso7PVchSGWpGXEmcUHRDuTEux1tkvE",
      refund_to: "0x0221a7568a88c46b619a439399ae60fed55cff23",
      destination_asset: "nep141:zec.omft.near",
      deadline: "1795102941",
      received: "1500000",
      held: "0",
      settle_at: null,
      refunded: true,
      refunded_amount: "1800000000000000",
    },
    orders: [],
    payouts: [
      {
        id: "1",
        state: "refunded",
        amount: "1800000000000000",
        dest_amount: null,
      },
    ],
  })

  it("parses a trade the owner closed early", () => {
    expect(
      xcScanTradeDetailSchema.parse(closedTrade("closed")).trade.status,
    ).toBe("closed")
  })

  it("reads a status it doesn't know, like legacy refunded, as unknown", () => {
    expect(
      xcScanTradeDetailSchema.parse(closedTrade("refunded")).trade.status,
    ).toBe("unknown")
  })
})
