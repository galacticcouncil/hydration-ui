import { authPathOf } from "@galacticcouncil/xc-intents"
import { decodeAbiParameters, hexToBytes } from "viem"
import { describe, expect, it } from "vitest"

import {
  type GetAsset,
  intentEntryToOrder,
  withXcSwapIntent,
  withXcTwapTrade,
} from "@/modules/trade/orders/lib/buildOrderRows"
import {
  getOrderDestination,
  getXcTwapInfo,
  OrderKind,
  OrderStatus,
  XcDestinationDisplay,
} from "@/modules/trade/orders/lib/orderData"
import {
  dcaIntent,
  DISPATCHER,
  forward,
  FORWARD_DATA,
  SWAP_FORWARD_DATA,
  swapIntent,
} from "@/modules/trade/orders/lib/xcTwap.fixture"
import type { TAsset } from "@/providers/assetsProvider"

const HOLLAR = { id: "222", symbol: "HOLLAR", decimals: 18 } as TAsset
const WETH = {
  id: "20",
  symbol: "WETH",
  decimals: 18,
  existentialDeposit: "5000000000000",
} as TAsset

const getAsset: GetAsset = (id) => (String(id) === "20" ? WETH : HOLLAR)

const ZEC: XcDestinationDisplay = {
  symbol: "ZEC",
  decimals: 8,
  logo: "zec.svg",
  chainLogo: "zcash.svg",
}

const getXcDestination = (ledgerId: string) =>
  ledgerId === "nep141:zec.omft.near" ? ZEC : null

const ID = 33113655064623107617176158217601n

describe("intentEntryToOrder: xc TWAP", () => {
  it("builds an xc row from a live xc TWAP intent", () => {
    const order = intentEntryToOrder(
      { id: ID, intent: dcaIntent(forward()) },
      getAsset,
      getXcDestination,
    )

    expect(order?.kind).toBe(OrderKind.Dca)
    expect(order && "limitPrice" in order && order.limitPrice).toBeNull()
    expect(order?.fromAmountBudget).toBe("5.55")
    expect(order && "singleTradeSize" in order && order.singleTradeSize).toBe(
      "1.85",
    )

    const xc = order && getXcTwapInfo(order)
    expect(xc?.authPath.startsWith("0x3a6dae64")).toBe(true)
    expect(xc?.terms.recipient).toBe("t1RPpso7PVchSGWpGXEmcUHRDuTEux1tkvE")
    expect(xc?.destination).toEqual(ZEC)
  })

  it("keeps the xc row when the destination is unknown", () => {
    const order = intentEntryToOrder(
      { id: ID, intent: dcaIntent(forward()) },
      getAsset,
    )

    const xc = order && getXcTwapInfo(order)
    expect(xc?.destination).toBeNull()
    expect(order && getOrderDestination(order).symbol).toBe(
      "nep141:zec.omft.near",
    )
    expect(order && "limitPrice" in order && order.limitPrice).toBeNull()
  })

  it("leaves a plain DCA into WETH unchanged", () => {
    const order = intentEntryToOrder(
      { id: ID, intent: dcaIntent(undefined) },
      getAsset,
      getXcDestination,
    )

    expect(order && getXcTwapInfo(order)).toBeNull()
    // amount_out is above WETH's ED, so today's rule classes it as a limit TWAP
    expect(order && "limitPrice" in order && order.limitPrice).not.toBeNull()
  })
})

const SWAP_ID = 33124827925467160165818040331134n

describe("intentEntryToOrder: xc swap", () => {
  it("builds an xc swap row, not a limit order, from a live xc swap intent", () => {
    const order = intentEntryToOrder(
      {
        id: SWAP_ID,
        intent: swapIntent(forward(DISPATCHER, hexToBytes(SWAP_FORWARD_DATA))),
      },
      getAsset,
      getXcDestination,
    )

    expect(order?.kind).toBe(OrderKind.Dca)
    expect(order?.fromAmountBudget).toBe("1.3")
    expect(order && "singleTradeSize" in order && order.singleTradeSize).toBe(
      "1.3",
    )
    expect(order && "limitPrice" in order && order.limitPrice).toBeNull()

    const xc = order && getXcTwapInfo(order)
    expect(xc?.kind).toBe("swap")
    expect(xc?.authPath.startsWith("0xcddd9848")).toBe(true)
    expect(xc?.destination).toEqual(ZEC)
  })

  it("keeps a plain Swap intent a limit order", () => {
    const order = intentEntryToOrder(
      { id: SWAP_ID, intent: swapIntent(undefined) },
      getAsset,
      getXcDestination,
    )

    expect(order?.kind).toBe(OrderKind.Limit)
    expect(order && getXcTwapInfo(order)).toBeNull()
  })
})

describe("withXcTwapTrade", () => {
  const [, , packed] = decodeAbiParameters(
    [{ type: "address" }, { type: "uint256" }, { type: "bytes" }],
    FORWARD_DATA,
  )
  const trade = { auth_path: authPathOf(packed), terms: packed }
  const plainDca = () =>
    intentEntryToOrder({ id: ID, intent: dcaIntent(undefined) }, getAsset)!

  it("relabels a history row from its scan trade", () => {
    const order = withXcTwapTrade(plainDca(), trade, getXcDestination)

    const xc = getXcTwapInfo(order)
    expect(xc?.authPath).toBe(trade.auth_path)
    expect(xc?.terms.recipient).toBe("t1RPpso7PVchSGWpGXEmcUHRDuTEux1tkvE")
    expect(xc?.destination).toEqual(ZEC)
    expect("limitPrice" in order && order.limitPrice).toBeNull()
    expect(order.fromAmountBudget).toBe("5.55")
  })

  it("leaves the row as it is without a trade or with bad terms", () => {
    const order = plainDca()

    expect(withXcTwapTrade(order, undefined, getXcDestination)).toBe(order)
    expect(withXcTwapTrade(order, null, getXcDestination)).toBe(order)
    expect(
      withXcTwapTrade(
        order,
        { auth_path: trade.auth_path, terms: "0xdead" },
        getXcDestination,
      ),
    ).toBe(order)
  })

  it("relabels a finished swap intent row as an xc swap", () => {
    const [, , swapPacked] = decodeAbiParameters(
      [{ type: "address" }, { type: "uint256" }, { type: "bytes" }],
      SWAP_FORWARD_DATA,
    )
    const swapTrade = { auth_path: authPathOf(swapPacked), terms: swapPacked }
    const swap = intentEntryToOrder(
      { id: SWAP_ID, intent: swapIntent(undefined) },
      getAsset,
    )!

    const order = withXcTwapTrade(
      { ...swap, status: OrderStatus.Completed, fromAmountExecuted: "1.3" },
      swapTrade,
      getXcDestination,
    )

    expect(order.kind).toBe(OrderKind.Dca)
    expect(order.status).toBe(OrderStatus.Completed)
    expect(order.fromAmountBudget).toBe("1.3")
    expect(order.fromAmountExecuted).toBe("1.3")
    expect(getXcTwapInfo(order)).toMatchObject({
      kind: "swap",
      authPath: swapTrade.auth_path,
      destination: ZEC,
    })
  })

  it("labels a relabelled DCA row as a TWAP", () => {
    const order = withXcTwapTrade(plainDca(), trade, getXcDestination)

    expect(getXcTwapInfo(order)?.kind).toBe("twap")
  })
})

describe("withXcSwapIntent", () => {
  const expiredSwap = () => ({
    ...intentEntryToOrder(
      { id: SWAP_ID, intent: swapIntent(undefined) },
      getAsset,
    )!,
    status: OrderStatus.Expired,
  })

  it("relabels an expired swap row as an xc swap from its submitted intent", () => {
    const order = withXcSwapIntent(
      expiredSwap(),
      swapIntent(forward(DISPATCHER, hexToBytes(SWAP_FORWARD_DATA))),
      getXcDestination,
    )

    expect(order.kind).toBe(OrderKind.Dca)
    expect(order.status).toBe(OrderStatus.Expired)
    expect(getXcTwapInfo(order)).toMatchObject({
      kind: "swap",
      destination: ZEC,
    })
    expect(getXcTwapInfo(order)?.authPath.startsWith("0xcddd9848")).toBe(true)
    expect(getOrderDestination(order)).toEqual(ZEC)
  })

  it("leaves the row as it is without a dispatcher forward", () => {
    const order = expiredSwap()

    expect(withXcSwapIntent(order, null, getXcDestination)).toBe(order)
    expect(
      withXcSwapIntent(order, swapIntent(undefined), getXcDestination),
    ).toBe(order)
    expect(
      withXcSwapIntent(
        order,
        swapIntent(forward("0x0000000000000000000000000000000000000001")),
        getXcDestination,
      ),
    ).toBe(order)
  })
})
