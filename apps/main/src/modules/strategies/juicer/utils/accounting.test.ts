import { describe, expect, it } from "vitest"

import {
  computeVaultApr,
  positionApr,
  primeSupplyApr,
  sharePrice,
  withdrawalComplete,
  withdrawalState,
} from "./accounting"
import { targetLoopLeverage, toApy } from "./yieldRate"

const rates = {
  targetLtv: 0.75,
  leverage: 5,
  borrowRate: 0.044,
  primeSupplyApy: 6.5,
  protocolFeeBps: 500,
  mainDiscountBps: 0,
  loopDiscountBps: 0,
}

describe("Juicer return estimate", () => {
  it("charges the harvest fee before paying Main interest", () => {
    expect(computeVaultApr(rates)).toBeCloseTo(6.594852842149837, 8)
  })

  it("discounts only the Main borrowing leg", () => {
    expect(computeVaultApr({ ...rates, mainDiscountBps: 10_000 })).toBeCloseTo(
      9.8948528421,
      8,
    )
    expect(computeVaultApr({ ...rates, mainDiscountBps: 5_000 })).toBeCloseTo(
      8.2448528421,
      8,
    )
  })

  it("discounts the loop leg by its own rate, before the fee", () => {
    expect(computeVaultApr({ ...rates, loopDiscountBps: 9_000 })).toBeCloseTo(
      17.8808528421,
      8,
    )
    expect(
      computeVaultApr({
        ...rates,
        protocolFeeBps: 6_900,
        mainDiscountBps: 4_000,
        loopDiscountBps: 9_000,
      }),
    ).toBeCloseTo(4.9316467169, 8)
  })

  it("retains the previous two-leg result at zero fee and zero discount", () => {
    expect(computeVaultApr({ ...rates, protocolFeeBps: 0 })).toBeCloseTo(
      7.115634570684039,
      8,
    )
  })

  it("does not invent fee or discount data when the read is missing", () => {
    expect(computeVaultApr({ ...rates, protocolFeeBps: null })).toBeNull()
    expect(computeVaultApr({ ...rates, mainDiscountBps: undefined })).toBeNull()
    expect(computeVaultApr({ ...rates, loopDiscountBps: null })).toBeNull()
  })

  it("rejects invalid inputs and does not display positive return at a full fee", () => {
    expect(computeVaultApr({ ...rates, protocolFeeBps: 10_000 })).toBeCloseTo(
      -3.3,
    )
    expect(computeVaultApr({ ...rates, leverage: Number.NaN })).toBeNull()
    expect(computeVaultApr({ ...rates, mainDiscountBps: 10_001 })).toBeNull()
    expect(computeVaultApr({ ...rates, loopDiscountBps: 10_001 })).toBeNull()
  })

  it("reports negative carry rather than hiding it and rejects impossible APY", () => {
    expect(computeVaultApr({ ...rates, primeSupplyApy: 0 })).toBeCloseTo(-16.5)
    expect(computeVaultApr({ ...rates, primeSupplyApy: -100 })).toBeNull()
  })
})

describe("Juicer current yield", () => {
  const terms = {
    borrowRate: 0.05354076730768043,
    protocolFeeBps: 6900,
    loopDiscountBps: 9000,
    mainDiscountBps: 4000,
  }
  const jeth = {
    collateralUsd: 50504.05213492,
    suppliedUsd: 207498.51739147,
    loopDebtUsd: 167478.61996534,
    mainDebtUsd: 39403.28933185,
  }
  const jbtc = {
    collateralUsd: 34648.4792308,
    suppliedUsd: 141252.44292028,
    loopDebtUsd: 114009.31681063,
    mainDebtUsd: 27527.1935602,
  }

  it("distinguishes both deployed positions from their common target at block 18,201,669", () => {
    const primeSupplyApy = 10.24426785
    const prime = primeSupplyApr(primeSupplyApy)
    expect(toApy(positionApr(jeth, terms, prime))).toBeCloseTo(9.8175565, 6)
    expect(toApy(positionApr(jbtc, terms, prime))).toBeCloseTo(9.6663401, 6)
    expect(
      toApy(
        computeVaultApr({
          ...terms,
          targetLtv: 0.78,
          leverage: targetLoopLeverage(1.05, 8800),
          primeSupplyApy,
        }),
      ),
    ).toBeCloseTo(12.0637692, 6)

    const weeklyPrime = 0.07121133972737939
    expect(positionApr(jeth, terms, weeklyPrime)).toBeCloseTo(6.013087, 5)
    expect(positionApr(jbtc, terms, weeklyPrime)).toBeCloseTo(5.901257, 5)
  })

  it("charges interest on idle borrowing without earning PRIME on it", () => {
    const idle = {
      ...jeth,
      suppliedUsd: 0,
      loopDebtUsd: 0,
      mainDebtUsd: jeth.collateralUsd,
    }
    expect(positionApr(idle, terms, 0.1)).toBeCloseTo(-3.212446, 6)
    expect(positionApr({ ...idle, mainDebtUsd: 0 }, terms, 0.1)).toBe(0)
  })

  it("does not substitute the target for unavailable or invalid position data", () => {
    expect(positionApr(undefined, terms, 0.1)).toBeNull()
    expect(positionApr({ ...jbtc, collateralUsd: 0 }, terms, 0.1)).toBeNull()
    expect(positionApr({ ...jbtc, mainDebtUsd: -1 }, terms, 0.1)).toBeNull()
    expect(positionApr(jbtc, terms, primeSupplyApr(null))).toBeNull()
    expect(positionApr(jbtc, terms, Number.NaN)).toBeNull()
  })
})

describe("Juicer withdrawal lifecycle", () => {
  it("does not round an unpaid wei to a fully settled withdrawal", () => {
    const debt = 10n ** 24n
    expect(Number(debt - 1n) / Number(debt)).toBe(1)
    expect(withdrawalComplete(true, debt - 1n, debt)).toBe(false)
    expect(withdrawalComplete(true, debt, debt)).toBe(true)
    expect(withdrawalComplete(false, 0n, 0n)).toBe(false)
    expect(withdrawalComplete(true, 0n, 0n)).toBe(true)
  })
  const request = {
    active: true,
    started: false,
    eligibleAt: 43_200_000,
    now: 0,
    complete: false,
    settledAmount: 0,
  }

  it("keeps a request in cooldown before it can start", () => {
    expect(withdrawalState(request)).toBe("cooldown")
  })

  it("does not promise settlement when the cooldown expires", () => {
    expect(withdrawalState({ ...request, now: 43_200_000 })).toBe("pending")
  })

  it("keeps an unfunded started claim pending instead of writing it off", () => {
    expect(withdrawalState({ ...request, started: true })).toBe("pending")
    expect(
      withdrawalState({ ...request, started: true, settledAmount: 0.4 }),
    ).toBe("partial")
  })

  it("distinguishes settled collateral from a completed claim", () => {
    expect(withdrawalState({ ...request, started: true, complete: true })).toBe(
      "settled",
    )
    expect(
      withdrawalState({
        ...request,
        started: true,
        complete: true,
        active: false,
      }),
    ).toBe("claimed")
  })
})

describe("sharePrice", () => {
  it("scales the underlying price by the WAD exchange rate", () => {
    expect(sharePrice("2500", 1_000_000_000_000_000_000n)).toBe("2500")
    expect(sharePrice("2500", 1_040_000_000_000_000_000n)).toBe("2600")
  })

  it("has no price when the underlying has none", () => {
    expect(sharePrice(null, 1_000_000_000_000_000_000n)).toBeNull()
  })
})
