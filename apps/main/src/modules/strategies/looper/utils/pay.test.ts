import { describe, expect, it } from "vitest"

import { getPayLimits } from "@/modules/strategies/looper/utils/pay"

const HDX = "0"
const VDOT = "15"
const DOT = "5"

const vdotPosition = {
  balance: "250.5",
  decimals: 10,
  existentialDeposit: "0.01",
  payAssetId: VDOT,
  budgetAssetId: HDX,
  feeBudget: "100",
}

describe("getPayLimits", () => {
  it("leaves the fee behind when it is paid in the collateral", () => {
    const { maxBalance, requiredBudget } = getPayLimits({
      ...vdotPosition,
      txFee: { assetId: VDOT, amount: "0.0123456789" },
    })

    expect(maxBalance).toBe("250.4772839507")
    expect(requiredBudget).toBe("100")
  })

  it("adds the fee to the fee budget when it is paid in HDX", () => {
    const { maxBalance, requiredBudget } = getPayLimits({
      ...vdotPosition,
      txFee: { assetId: HDX, amount: "20" },
    })

    expect(maxBalance).toBe("250.5")
    expect(requiredBudget).toBe("120.6")
  })

  it("keeps the fee and the fee budget back when paying with HDX", () => {
    const { maxBalance } = getPayLimits({
      ...vdotPosition,
      balance: "1000",
      decimals: 12,
      existentialDeposit: "1",
      payAssetId: HDX,
      txFee: { assetId: HDX, amount: "20" },
    })

    expect(maxBalance).toBe("878.4")
  })

  it("is zero when the balance can't cover the fee and the fee budget", () => {
    const { maxBalance, requiredBudget } = getPayLimits({
      ...vdotPosition,
      balance: "15",
      decimals: 12,
      payAssetId: HDX,
      txFee: { assetId: HDX, amount: "20" },
    })

    expect(maxBalance).toBe("0")
    expect(requiredBudget).toBe("120.6")
  })

  it("holds nothing back for a fee paid in another asset", () => {
    const { maxBalance, requiredBudget } = getPayLimits({
      ...vdotPosition,
      txFee: { assetId: DOT, amount: "0.05" },
    })

    expect(maxBalance).toBe("250.5")
    expect(requiredBudget).toBe("100")
  })

  it("doesn't know what an open needs before the fee is known", () => {
    expect(getPayLimits(vdotPosition).requiredBudget).toBeUndefined()
  })
})
