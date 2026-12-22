import { describe, expect, it } from "vitest"

import {
  type EntryState,
  getEntryPrice,
} from "@/modules/strategies/looper/utils/entryPrice"

const usd = (value: number) => BigInt(Math.round(value * 1e8))
const wad = (value: number) => BigInt(Math.round(value * 1e9)) * 10n ** 9n
const units = (value: number) => BigInt(Math.round(value * 1e8))

const state = (
  size: number,
  debt: number,
  price: number,
  debtPrice = 1,
): EntryState => {
  const nav = size - (debt * debtPrice) / price
  return {
    nav: units(nav),
    leverage: wad(size / nav),
    price: usd(price),
    debtPrice: usd(debtPrice),
  }
}

describe("a long", () => {
  // 1 BTC at $40k, 3x
  const opened = {
    amount: units(1),
    price: usd(40_000),
    before: null,
    after: state(3, 80_000, 40_000),
  }

  it("enters at the price it was built at, swap losses included", () => {
    expect(getEntryPrice("long", [opened])).toBeCloseTo(40_000, 1)
    // the same debt bought 1% less
    expect(
      getEntryPrice("long", [
        { ...opened, after: state(2.98, 80_000, 40_000) },
      ]),
    ).toBeCloseTo(120_000 / 2.98, 0)
  })

  // at $60k the 3x is down to 1.8x; 0.1 BTC re-levers all of it, to 5.3 BTC
  const topUp = {
    amount: units(0.1),
    price: usd(60_000),
    before: state(3, 80_000, 60_000),
    after: state(5.3, 212_000, 60_000),
  }

  it("weighs a top-up by all its ramp bought, not by the deposit", () => {
    // 3 at $40k and 2.3 at $60k; by the deposits alone it would be $41,818
    expect(getEntryPrice("long", [opened, topUp])).toBeCloseTo(48_679.2, 0)
  })

  it("keeps its average through a withdrawal", () => {
    // half sold at $60k before the top-up: 1.5 at $40k and 1 at $60k
    const halved = {
      amount: units(0.1),
      price: usd(60_000),
      before: state(1.5, 40_000, 60_000),
      after: state(2.5, 94_000, 60_000),
    }
    expect(getEntryPrice("long", [opened, halved])).toBeCloseTo(48_000, 0)
  })

  it("averages in only the deposit when the ramp has nothing to borrow", () => {
    const deleveraging = {
      amount: units(1),
      price: usd(30_000),
      before: state(3, 80_000, 30_000),
      after: state(4, 80_000, 30_000),
    }
    expect(getEntryPrice("long", [opened, deleveraging])).toBeCloseTo(37_500, 0)
  })
})

describe("a short", () => {
  // mainnet position #8: 100 USDT, 0.00434582 tBTC sold for 197.292045 USDT
  const opened = {
    amount: 100_000_000n,
    price: 99_885_645n,
    before: null,
    after: {
      nav: 99_859_795n,
      leverage: 2_977_096_970_310_047_543n,
      price: 99_885_645n,
      debtPrice: 4_537_848_100_000n,
    },
  }

  it("enters at the average price its swaps sold for", () => {
    const sold = (197.292045 * 0.99885645) / 0.004345819995
    expect(getEntryPrice("short", [opened])! / sold).toBeCloseTo(1, 4)
  })

  it("averages a top-up by what it sold", () => {
    // 1 sold at $100, then 3 more at $80
    expect(
      getEntryPrice("short", [
        {
          amount: units(50),
          price: usd(1),
          before: null,
          after: state(150, 1, 1, 100),
        },
        {
          amount: units(90),
          price: usd(1),
          before: state(150, 1, 1, 80),
          after: state(480, 4, 1, 80),
        },
      ]),
    ).toBeCloseTo(85, 3)
  })

  it("has no price before its first swap fills", () => {
    expect(
      getEntryPrice("short", [
        {
          ...opened,
          after: { ...opened.after, nav: opened.amount, leverage: wad(1) },
        },
      ]),
    ).toBeNull()
  })
})
