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

  describe("with a budget swap", () => {
    const budgetWallet = {
      balance: "0",
      decimals: 12,
      existentialDeposit: "1",
      cost: "2",
    }

    it("buys the whole budget and holds back what it may cost", () => {
      const limits = getPayLimits({
        ...vdotPosition,
        txFee: { assetId: DOT, amount: "0.05" },
        budgetWallet,
      })

      expect(limits.budgetSwap).toEqual({
        amountOut: "100",
        maxAmountIn: "2.02",
      })
      expect(limits.maxBalance).toBe("248.48")
      expect(limits.missingForFee).toBeNull()
    })

    it("holds back both the fee and the swap when the collateral pays the fee", () => {
      const { maxBalance } = getPayLimits({
        ...vdotPosition,
        txFee: { assetId: VDOT, amount: "0.1" },
        budgetWallet,
      })

      expect(maxBalance).toBe("248.367")
    })

    it("buys only what's missing", () => {
      const { budgetSwap, maxBalance } = getPayLimits({
        ...vdotPosition,
        txFee: { assetId: DOT, amount: "0.05" },
        budgetWallet: { ...budgetWallet, balance: "75" },
      })

      expect(budgetSwap).toEqual({ amountOut: "25", maxAmountIn: "0.505" })
      expect(maxBalance).toBe("249.995")
    })

    it("buys the fee back too when it is paid in HDX", () => {
      const { budgetSwap, missingForFee } = getPayLimits({
        ...vdotPosition,
        txFee: { assetId: HDX, amount: "20" },
        budgetWallet: { ...budgetWallet, balance: "50" },
      })

      expect(budgetSwap?.amountOut).toBe("70.6")
      expect(missingForFee).toBeNull()
    })

    it("never buys a sliver", () => {
      const { budgetSwap } = getPayLimits({
        ...vdotPosition,
        txFee: { assetId: DOT, amount: "0.05" },
        budgetWallet: { ...budgetWallet, balance: "99.999" },
      })

      expect(budgetSwap?.amountOut).toBe("1")
    })

    it("swaps nothing when the wallet covers the budget and the fee", () => {
      const inOtherAsset = getPayLimits({
        ...vdotPosition,
        txFee: { assetId: DOT, amount: "0.05" },
        budgetWallet: { ...budgetWallet, balance: "100" },
      })
      const inHdx = getPayLimits({
        ...vdotPosition,
        txFee: { assetId: HDX, amount: "20" },
        budgetWallet: { ...budgetWallet, balance: "120.6" },
      })

      expect(inOtherAsset.budgetSwap).toBeNull()
      expect(inOtherAsset.maxBalance).toBe("250.5")
      expect(inHdx.budgetSwap).toBeNull()
    })

    it("can't pay an HDX fee out of the HDX it is about to buy", () => {
      const { missingForFee } = getPayLimits({
        ...vdotPosition,
        txFee: { assetId: HDX, amount: "20" },
        budgetWallet: { ...budgetWallet, balance: "21.5" },
      })

      expect(missingForFee).toBe("21.6")
    })

    it("has no limit on the swap until its cost is known", () => {
      const { budgetSwap } = getPayLimits({
        ...vdotPosition,
        txFee: { assetId: DOT, amount: "0.05" },
        budgetWallet: { ...budgetWallet, cost: undefined },
      })

      expect(budgetSwap).toEqual({ amountOut: "100", maxAmountIn: undefined })
    })

    it("waits for the fee before it plans a swap", () => {
      expect(
        getPayLimits({ ...vdotPosition, budgetWallet }).budgetSwap,
      ).toBeNull()
    })
  })
})
