import { describe, expect, it } from "vitest"

import {
  XcScanPayout,
  XcScanTradeDetail,
  XcScanTradeStatus,
} from "@/api/xcIntents"
import {
  resolveXcSwap,
  resolveXcSwapTrade,
} from "@/modules/transactions/utils/toasts/xcSwap"

const payout = (state: XcScanPayout["state"]): XcScanPayout => ({
  id: "1",
  state,
  amount: "100",
})

const detail = (
  status: XcScanTradeStatus,
  payouts: XcScanPayout[] = [],
): XcScanTradeDetail => ({
  trade: {
    auth_path: "0xabc",
    terms: "0x",
    status,
    owner: "0xowner",
    recipient: "recipient",
    refund_to: "0xrefund",
    destination_asset: "ZEC",
    deadline: "0",
    received: "0",
  },
  orders: [],
  payouts,
})

describe("resolveXcSwapTrade", () => {
  it("keeps polling until scan has indexed the trade", () => {
    expect(resolveXcSwapTrade(null)).toBeNull()
  })

  it.each<XcScanTradeStatus>(["pending", "closing"])(
    "keeps polling while the trade is %s",
    (status) => {
      expect(resolveXcSwapTrade(detail(status))).toBeNull()
    },
  )

  it("is a success when the trade completed and delivered", () => {
    expect(resolveXcSwapTrade(detail("completed", [payout("delivered")]))).toBe(
      "success",
    )
  })

  it("is a warning when a completed trade refunded a payout", () => {
    expect(
      resolveXcSwapTrade(
        detail("completed", [payout("delivered"), payout("refunded")]),
      ),
    ).toBe("warning")
  })

  it("is a warning when the trade was closed", () => {
    expect(resolveXcSwapTrade(detail("closed"))).toBe("warning")
  })

  it("is an error when the trade expired, refunded or not", () => {
    expect(resolveXcSwapTrade(detail("expired"))).toBe("error")
    expect(resolveXcSwapTrade(detail("expired", [payout("refunded")]))).toBe(
      "error",
    )
  })
})

describe("resolveXcSwap", () => {
  it("keeps polling without a scan trade until the intent must have ended", () => {
    expect(resolveXcSwap(null, 89)).toBeNull()
  })

  it("is an error when scan still has no trade after that", () => {
    expect(resolveXcSwap(null, 90)).toBe("error")
  })

  it("follows the scan trade once there is one, whatever its age", () => {
    expect(resolveXcSwap(detail("pending"), 90)).toBeNull()
    expect(resolveXcSwap(detail("completed"), 0)).toBe("success")
    expect(resolveXcSwap(detail("completed"), 90)).toBe("success")
  })
})
