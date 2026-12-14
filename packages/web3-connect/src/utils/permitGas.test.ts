import { describe, expect, it } from "vitest"

import {
  getDispatchWeight,
  getPermitGasFromWeight,
  getPermitGasLimit,
} from "./permitGas"

const gasLimit = (ref_time: bigint, proof_size: bigint) => {
  const weight = getDispatchWeight({ ref_time, proof_size })
  return getPermitGasLimit(getPermitGasFromWeight(weight), weight)
}

describe("dispatch gas limit", () => {
  it("covers the proof size of a farm exit with an Omnipool withdrawal", () => {
    // Extrinsic 18116291-3 ran out of gas at 348,010; it needs 379,923.
    expect(gasLimit(6_692_508_773n, 93_703n)).toBe(487_255n)
  })

  it("follows the ref time when that is the larger dimension", () => {
    expect(gasLimit(3_523_706_602n, 31_714n)).toBe(183_232n)
  })
})
