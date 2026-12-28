import { describe, expect, it } from "vitest"

import {
  getBestNetApy,
  getBuildBorrow,
  getCloseValue,
  getEntryCost,
  getExitCost,
  getExitSale,
  getIntentFloors,
  getMaxDeposit,
  getMaxLeverage,
  getSliderMaxLeverage,
  getWithdrawSale,
  isClosingWithdraw,
  projectLooperPosition,
} from "@/modules/strategies/looper/utils/projection"

const PRIME = { lt: 0.88, ltv: 0.85 }

describe("getMaxLeverage", () => {
  it("is bound by minHf for PRIME/HOLLAR", () => {
    expect(getMaxLeverage({ ...PRIME, minHf: 1.1 })).toBeCloseTo(5, 6)
    expect(getMaxLeverage({ ...PRIME, minHf: 1.15 })).toBeCloseTo(4.259, 3)
  })

  it("is bound by LTV when minHf sits close to LT", () => {
    expect(getMaxLeverage({ ...PRIME, minHf: 1 })).toBeCloseTo(1 / 0.15, 6)
  })

  it("is 0 when the threshold reaches minHf", () => {
    expect(getMaxLeverage({ lt: 1.1, ltv: 0.85, minHf: 1.1 })).toBe(0)
  })
})

describe("getSliderMaxLeverage", () => {
  it("keeps 1.10 / 0.22 at 5.0 despite float error", () => {
    expect(getSliderMaxLeverage(getMaxLeverage({ ...PRIME, minHf: 1.1 }))).toBe(
      5,
    )
  })

  it("floors to 0.1", () => {
    expect(getSliderMaxLeverage(4.259)).toBe(4.2)
  })
})

describe("getBestNetApy", () => {
  it("is best at max leverage for a positive-carry pair", () => {
    expect(
      getBestNetApy({
        minLeverage: 1.1,
        maxLeverage: 5,
        supplyApy: 0.095,
        borrowApy: 0.05,
      }),
    ).toEqual({ netApy: expect.closeTo(0.275, 6), leverage: 5 })
  })

  it("is best at the slider minimum, not 1×, for a negative-carry pair", () => {
    expect(
      getBestNetApy({
        minLeverage: 1.1,
        maxLeverage: 3,
        supplyApy: 0.02,
        borrowApy: 0.06,
      }),
    ).toEqual({ netApy: expect.closeTo(0.016, 6), leverage: 1.1 })
  })

  it("starts a short at its own minimum", () => {
    expect(
      getBestNetApy({
        minLeverage: 2,
        maxLeverage: 4,
        supplyApy: 0.01,
        borrowApy: 0.05,
      }),
    ).toEqual({ netApy: expect.closeTo(-0.03, 6), leverage: 2 })
  })
})

describe("projectLooperPosition", () => {
  it("sizes a 3× PRIME/HOLLAR position", () => {
    const p = projectLooperPosition({
      amount: 1000,
      collateralPriceUsd: 1,
      debtPriceUsd: 1,
      leverage: 3,
      ...PRIME,
      minHf: 1.1,
      supplyApy: 0.095,
      borrowApy: 0.05,
    })
    expect(p.collateral).toBe(3000)
    expect(p.debt).toBe(2000)
    expect(p.healthFactor).toBeCloseTo(1.32, 6)
    expect(p.netApy).toBeCloseTo(0.185, 6)
  })
})

describe("getIntentFloors", () => {
  const base = {
    collateralDecimals: 6,
    debtDecimals: 18,
    collateralPriceInDebt: 1,
    debtEd: 2n * 10n ** 16n,
    aCollateralEd: 9_901n,
  }

  it("takes 1% of a large deposit", () => {
    expect(getIntentFloors({ ...base, amount: 1000n * 10n ** 6n })).toEqual({
      minIntentDebt: 10n * 10n ** 18n,
      minIntentAToken: 10n * 10n ** 6n,
    })
  })

  it("falls back to 2 × ED for a small deposit", () => {
    expect(getIntentFloors({ ...base, amount: 10n ** 6n })).toEqual({
      minIntentDebt: 4n * 10n ** 16n,
      minIntentAToken: 19_802n,
    })
  })
})

describe("getEntryCost", () => {
  // position #3 on lark3: 1 PRIME at ~3.4×, 2.5213 HOLLAR swapped for 2.3554 PRIME
  it("is the swap shortfall against the oracle, as a share of the deposit", () => {
    const { cost, percent } = getEntryCost({
      amount: 1,
      debt: 2.52134149,
      quotedOut: 2.355359,
      collateralPriceInDebt: 1.06695069,
    })
    expect(cost).toBeCloseTo(0.00777, 5)
    expect(percent).toBeCloseTo(0.777, 3)
  })

  it("is zero without a deposit, negative when the swaps beat the oracle", () => {
    expect(
      getEntryCost({
        amount: 0,
        debt: 1,
        quotedOut: 1,
        collateralPriceInDebt: 1,
      }).cost,
    ).toBe(0)
    expect(
      getEntryCost({
        amount: 1,
        debt: 1,
        quotedOut: 2,
        collateralPriceInDebt: 1,
      }).cost,
    ).toBe(-1)
  })
})

describe("getExitSale", () => {
  it("sells the share of the debt that the withdraw takes of the net value", () => {
    // 3× on 100: 200 of collateral backs the debt, a quarter of it goes
    expect(getExitSale({ amount: 25, nav: 100, leverage: 3 })).toBe(50)
  })

  it("sells all of it, never more, when withdrawing everything", () => {
    expect(getExitSale({ amount: 120, nav: 100, leverage: 3 })).toBe(200)
    expect(getExitSale({ amount: 1, nav: 0, leverage: 3 })).toBe(0)
  })
})

describe("getWithdrawSale", () => {
  it("grosses a partial withdraw's sale up by the trade limit, as each unwind rung does", () => {
    // 3× on 100: a quarter of the 200 backing the debt is 50, sold as 50 ÷ 0.95
    expect(
      getWithdrawSale({ amount: 25, nav: 100, leverage: 3, tradeLimit: 0.05 }),
    ).toBeCloseTo(52.631579, 6)
  })

  it("sells nothing at a trade limit of 100%", () => {
    expect(
      getWithdrawSale({ amount: 25, nav: 100, leverage: 3, tradeLimit: 1 }),
    ).toBe(0)
  })
})

describe("getCloseValue", () => {
  it("is the net value less the exit cost of selling size − nav", () => {
    // 3.lark short tBTC: 102.83 USDT at 2×, 102.83 USDT sold at 100k USDT/tBTC
    // should buy 0.0010283 tBTC; 0.0009995 tBTC is 2.88 USDT short
    expect(
      getCloseValue({
        nav: 102.83,
        leverage: 2,
        quote: { sold: 102.83, out: 0.0009995 },
        collateralPriceInDebt: 0.00001,
      }),
    ).toBeCloseTo(99.95, 6)
  })

  // Four mainnet closes: the position just before the close, what its steps sold
  // and bought, and what it paid out, with the oracle prices of the close block.
  it.each([
    {
      pair: "HUSDC/USDC",
      nav: 15144.82894443,
      leverage: 6.3419820411,
      quote: { sold: 81614.67017243, out: 81667.714551 },
      paid: { collateral: 14433.56300862, debt: 452.683828 },
      priceUsd: { collateral: 1.00371826, debt: 0.99986715 },
    },
    {
      pair: "HUSDC/USDT",
      nav: 6302.21084535,
      leverage: 6.25279746532,
      quote: { sold: 33368.81427191, out: 33385.059998 },
      paid: { collateral: 6037.63372782, debt: 116.737811 },
      priceUsd: { collateral: 1.00379021, debt: 0.99883979 },
    },
    {
      pair: "PRIME/HOLLAR",
      nav: 70.185527,
      leverage: 4.95687104084,
      quote: { sold: 279.502919, out: 302.0801284 },
      paid: { collateral: 68.397693, debt: 3.07655265 },
      priceUsd: { collateral: 1.07665572, debt: 1 },
    },
    {
      pair: "HUSDT/USDT",
      nav: 10.09099413,
      leverage: 6.32965221497,
      quote: { sold: 54.29629262, out: 54.346882 },
      paid: { collateral: 9.57619072, debt: 0.296058 },
      priceUsd: { collateral: 1.00384148, debt: 0.99883979 },
    },
  ])(
    "matches all that a real $pair close paid, within 0.03%",
    ({ nav, leverage, quote, paid, priceUsd }) => {
      const valueUsd =
        getCloseValue({
          nav,
          leverage,
          quote,
          collateralPriceInDebt: priceUsd.collateral / priceUsd.debt,
        })! * priceUsd.collateral
      const paidUsd =
        paid.collateral * priceUsd.collateral + paid.debt * priceUsd.debt

      expect(Math.abs(valueUsd / paidUsd - 1)).toBeLessThan(0.0003)
    },
  )

  it("is the net value when there is no debt to repay, which needs no quote", () => {
    expect(
      getCloseValue({
        nav: 50,
        leverage: 1,
        quote: undefined,
        collateralPriceInDebt: 1,
      }),
    ).toBe(50)
  })

  it("is unknown without a quote, not the net value", () => {
    expect(
      getCloseValue({
        nav: 50,
        leverage: 2,
        quote: undefined,
        collateralPriceInDebt: 1,
      }),
    ).toBeNull()
  })
})

// Mainnet positions on 2026-12-23. `limit`: the least net value a simulation of the
// contract's unwind lets a withdraw leave, 1.5x what a later close needs.
const VDOT_DOT = {
  nav: 45.4651811047,
  leverage: 7.288353997519458,
  healthFactor: 1.1010729199480054,
  targetLeverage: 7.3,
  minHf: 1.1,
  stepHf: 1.05,
  tradeLimit: 0.05,
  minIntentAToken: 0.504998724,
  minIntentDebt: 0.8457593877,
  collateralPriceInDebt: 1.67576,
}
const PRIME_HOLLAR = {
  nav: 17847.810864,
  leverage: 2.9765704446428076,
  healthFactor: 1.3252156017941124,
  targetLeverage: 3,
  minHf: 1.1,
  stepHf: 1.05,
  tradeLimit: 0.02,
  minIntentAToken: 180,
  minIntentDebt: 193.8599676,
  collateralPriceInDebt: 1.0781,
}
const USDT_SOL = {
  nav: 38.771808,
  leverage: 4.366287675151027,
  healthFactor: 1.1673568295267316,
  targetLeverage: 4,
  minHf: 1.1,
  stepHf: 1.05,
  tradeLimit: 0.02,
  minIntentAToken: 0.1,
  minIntentDebt: 0.001805466,
  collateralPriceInDebt: 0.0169433,
}
const TBTC_HOLLAR = {
  nav: 0.02074588021291031,
  leverage: 1.9032983530315222,
  healthFactor: 1.7909958483284512,
  targetLeverage: 2,
  minHf: 1.1,
  stepHf: 1.05,
  tradeLimit: 0.02,
  minIntentAToken: 0.0001,
  minIntentDebt: 4.52776850469,
  collateralPriceInDebt: 47257,
}

describe("isClosingWithdraw", () => {
  const quoteAt = (collateralPriceInDebt: number, loss = 0) => ({
    sold: 1,
    out: collateralPriceInDebt * (1 - loss),
  })

  it.each([
    { pair: "#3 vDOT/DOT", position: VDOT_DOT, limit: 2.629 },
    { pair: "#9 PRIME/HOLLAR", position: PRIME_HOLLAR, limit: 498.4 },
    { pair: "#10 USDT/SOL", position: USDT_SOL, limit: 0.3624 },
    { pair: "#12 tBTC/HOLLAR", position: TBTC_HOLLAR, limit: 0.0002179 },
  ])(
    "keeps $pair open just above $limit left and closes it just below",
    ({ position, limit }) => {
      const leaving = (left: number) =>
        isClosingWithdraw({
          ...position,
          amount: position.nav - left,
          quote: quoteAt(position.collateralPriceInDebt),
        })

      expect(leaving(limit * 1.001)).toBe(false)
      expect(leaving(limit * 0.999)).toBe(true)
    },
  )

  it("closes on Max, even when the swaps beat the oracle by more than the limit", () => {
    expect(
      isClosingWithdraw({
        ...VDOT_DOT,
        amount: VDOT_DOT.nav,
        quote: quoteAt(VDOT_DOT.collateralPriceInDebt, -0.01),
      }),
    ).toBe(true)
  })

  // 17,248 of #9 leaves 600 and sells 34,787 PRIME: 0.2% of that leaves 530, 0.4% 461
  it("counts the exit cost as gone", () => {
    const withdraw = { ...PRIME_HOLLAR, amount: PRIME_HOLLAR.nav - 600 }

    expect(isClosingWithdraw({ ...withdraw, quote: quoteAt(1.0781) })).toBe(
      false,
    )
    expect(
      isClosingWithdraw({ ...withdraw, quote: quoteAt(1.0781, 0.002) }),
    ).toBe(false)
    expect(
      isClosingWithdraw({ ...withdraw, quote: quoteAt(1.0781, 0.004) }),
    ).toBe(true)
  })

  // #9 sells 2.0169 PRIME per PRIME withdrawn, so its 2% limit costs 0.0403 at worst:
  // 16,600 leaves 578 and 16,700 leaves 474, against a limit of 498.4
  it("takes the whole trade limit as the cost when the quote can't be read", () => {
    const withdrawing = (amount: number) =>
      isClosingWithdraw({ ...PRIME_HOLLAR, amount, quote: undefined })

    expect(withdrawing(16_600)).toBe(false)
    expect(withdrawing(16_700)).toBe(true)
  })

  // #3's aToken floor of 0.505 vDOT alone sets a limit of 2.499 instead of 2.629
  it("goes by the collateral floor alone without a price", () => {
    const withdrawing = (amount: number) =>
      isClosingWithdraw({
        ...VDOT_DOT,
        collateralPriceInDebt: 0,
        amount,
        quote: undefined,
      })

    expect(withdrawing(VDOT_DOT.nav / 2)).toBe(false)
    // each vDOT withdrawn costs 0.33097 at worst: 32.2 leaves 2.608, 32.4 2.342
    expect(withdrawing(32.2)).toBe(false)
    expect(withdrawing(32.4)).toBe(true)
  })

  describe("without debt", () => {
    // what the contract reports: 1x, and the largest uint256 as the health factor
    const debtFree = {
      ...PRIME_HOLLAR,
      leverage: 1,
      healthFactor: Number(2n ** 256n - 1n) / 1e18,
      quote: undefined,
    }

    it("keeps the position for any part of it", () => {
      const { nav } = debtFree
      expect(isClosingWithdraw({ ...debtFree, amount: 1 })).toBe(false)
      expect(isClosingWithdraw({ ...debtFree, amount: nav - 0.01 })).toBe(false)
    })

    it("closes on Max", () => {
      expect(isClosingWithdraw({ ...debtFree, amount: debtFree.nav })).toBe(
        true,
      )
    })
  })
})

describe("getExitCost", () => {
  it("is the shortfall of the swap against the oracle, in collateral", () => {
    // 100 PRIME at 1.067 should buy 106.7 HOLLAR; 106.35 buys back ~0.328 PRIME less
    expect(
      getExitCost({
        sale: 100,
        quote: { sold: 100, out: 106.35 },
        collateralPriceInDebt: 1.067,
      }),
    ).toBeCloseTo(0.328, 3)
  })

  it("is negative when the swap beats the oracle", () => {
    expect(
      getExitCost({
        sale: 1,
        quote: { sold: 1, out: 2 },
        collateralPriceInDebt: 1,
      }),
    ).toBe(-1)
  })

  it("scales a quote for a slightly different sale to this one", () => {
    expect(
      getExitCost({
        sale: 200,
        quote: { sold: 100, out: 99 },
        collateralPriceInDebt: 1,
      }),
    ).toBe(2)
  })

  it("is nothing without a sale, which needs no quote", () => {
    expect(
      getExitCost({
        sale: 0,
        quote: undefined,
        collateralPriceInDebt: 1,
      }),
    ).toBe(0)
  })

  it("is unknown, not zero, when the sale has no quote or no price", () => {
    expect(
      getExitCost({ sale: 100, quote: undefined, collateralPriceInDebt: 1 }),
    ).toBeNull()
    expect(
      getExitCost({
        sale: 100,
        quote: { sold: 100, out: 99 },
        collateralPriceInDebt: 0,
      }),
    ).toBeNull()
  })
})

describe("getBuildBorrow", () => {
  // 100 at 3x and $2, $400 owed
  const base = {
    size: 300,
    debt: 400,
    targetLeverage: 3,
    tradeLimit: 0.01,
    minIntentDebt: 0,
    minIntentAToken: 0,
    collateralPriceInDebt: 2,
  }

  it("borrows for the deposit when the position is at its target", () => {
    expect(getBuildBorrow({ ...base, amount: 10 })).toBeCloseTo(40, 6)
  })

  it("also re-levers what a price move has moved", () => {
    // at $2.20 the equity is 260 / 2.2, which 3x takes 2 x $260 of debt for
    const input = { ...base, amount: 0, collateralPriceInDebt: 2.2 }
    expect(getBuildBorrow(input)).toBeCloseTo(120, 6)
    const over = { ...base, amount: 1, collateralPriceInDebt: 1.8 }
    expect(getBuildBorrow(over)).toBe(0)
  })

  it("stops at the first swap under either minimum", () => {
    // the first swap is $13.33, the next $8.89
    expect(
      getBuildBorrow({ ...base, amount: 10, minIntentDebt: 10 }),
    ).toBeCloseTo(13.333, 3)
    expect(getBuildBorrow({ ...base, amount: 10, minIntentDebt: 14 })).toBe(0)
    // 6.65 of collateral takes $13.43 at a 1% limit
    expect(getBuildBorrow({ ...base, amount: 10, minIntentAToken: 6.65 })).toBe(
      0,
    )
  })
})

describe("getMaxDeposit", () => {
  const base = {
    leverage: 3,
    collateralPriceUsd: 2,
    debtPriceUsd: 1,
    supplyRoom: null,
    debtRoom: null,
    ceilingRoomUsd: null,
  }

  it("is uncapped without rooms", () => {
    expect(getMaxDeposit(base)).toBeNull()
  })

  it("takes the tightest of supply, debt and ceiling room", () => {
    // supply: 300 / 3 = 100; debt: 200 * 1 / (2 * 2) = 50; ceiling: 80 / 4 = 20
    expect(getMaxDeposit({ ...base, supplyRoom: 300 })).toBe(100)
    expect(getMaxDeposit({ ...base, supplyRoom: 300, debtRoom: 200 })).toBe(50)
    expect(
      getMaxDeposit({
        ...base,
        supplyRoom: 300,
        debtRoom: 200,
        ceilingRoomUsd: 80,
      }),
    ).toBe(20)
  })

  it("never goes negative", () => {
    expect(getMaxDeposit({ ...base, supplyRoom: -5 })).toBe(0)
  })
})
