import { describe, expect, it } from "vitest"

import { getPayMaxBalance } from "@/modules/strategies/multiply/utils/pay"

const HDX = "0"

describe("getPayMaxBalance", () => {
  it("is the fee-adjusted balance when the pay asset isn't the fee-budget asset", () => {
    expect(
      getPayMaxBalance({
        spendable: "250.5",
        payAssetId: "10",
        feeAssetId: HDX,
        feeBudget: "100",
      }),
    ).toBe("250.5")
  })

  it("keeps the fee budget back when paying with the fee-budget asset", () => {
    expect(
      getPayMaxBalance({
        spendable: "1234.56",
        payAssetId: HDX,
        feeAssetId: HDX,
        feeBudget: "100",
      }),
    ).toBe("1134.56")
  })

  it("is zero when the balance can't cover the fee budget", () => {
    expect(
      getPayMaxBalance({
        spendable: "60",
        payAssetId: HDX,
        feeAssetId: HDX,
        feeBudget: "100",
      }),
    ).toBe("0")
  })
})
