import { describe, expect, it } from "vitest"

import { getPositionTpsl } from "@/modules/perps/utils/positionTpsl"

let nextOid = 1

const order = (
  coin: string,
  orderType: string,
  triggerPx: string,
  {
    isPositionTpsl = true,
    reduceOnly = true,
    side = "A" as "A" | "B",
    limitPx = "1",
  } = {},
) => ({
  oid: nextOid++,
  coin,
  orderType,
  triggerPx,
  isPositionTpsl,
  reduceOnly,
  side,
  limitPx,
})

describe("getPositionTpsl", () => {
  it("reads both sides for the coin, with their oids", () => {
    const tp = order("BTC", "Take Profit Market", "80000")
    const sl = order("BTC", "Stop Market", "72000")

    expect(
      getPositionTpsl(
        [tp, sl, order("ETH", "Stop Market", "2000")],
        "BTC",
        true,
      ),
    ).toEqual({
      tp: { oid: tp.oid, triggerPx: "80000", limitPx: null },
      sl: { oid: sl.oid, triggerPx: "72000", limitPx: null },
    })
  })

  it("keeps the limit of a limit trigger only", () => {
    const result = getPositionTpsl(
      [
        order("BTC", "Take Profit Limit", "80000", { limitPx: "79900" }),
        order("BTC", "Stop Market", "72000", { limitPx: "64800" }),
      ],
      "BTC",
      true,
    )

    expect(result.tp?.limitPx).toBe("79900")
    expect(result.sl?.limitPx).toBeNull()
  })

  it("gives null for a missing side", () => {
    expect(
      getPositionTpsl([order("BTC", "Stop Market", "72000")], "BTC", true).tp,
    ).toBeNull()
  })

  it("reads buy-side triggers for a short", () => {
    const short = getPositionTpsl(
      [order("BTC", "Stop Market", "72000", { side: "B" })],
      "BTC",
      false,
    )
    const long = getPositionTpsl(
      [order("BTC", "Stop Market", "72000", { side: "B" })],
      "BTC",
      true,
    )

    expect(short.sl?.triggerPx).toBe("72000")
    expect(long.sl).toBeNull()
  })

  it("ignores order-scoped, partial and non-reducing triggers", () => {
    expect(
      getPositionTpsl(
        [
          order("BTC", "Take Profit Market", "80000", {
            isPositionTpsl: false,
          }),
          order("BTC", "Stop Market", "72000", { reduceOnly: false }),
          order("BTC", "Limit", "70000", { isPositionTpsl: false }),
        ],
        "BTC",
        true,
      ),
    ).toEqual({ tp: null, sl: null })
  })
})
