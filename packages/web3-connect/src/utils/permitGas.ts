import { clampBigInt } from "@galacticcouncil/utils"

import {
  EVM_GAS_PER_PROOF_BYTE,
  EVM_GAS_TO_WEIGHT,
  EVM_MAX_GAS_LIMIT,
  EVM_MIN_GAS_LIMIT,
} from "@/config/evm"

const GAS_LIMIT_SURPLUS_PERCENT = 30n
const GAS_PRICE_SURPLUS_PERCENT = 5n

/**
 * A dispatch runs out of gas when either weight dimension exceeds the gas limit,
 * so this returns the ref time that covers the larger of the two.
 */
export const getDispatchWeight = (weight: {
  ref_time: bigint
  proof_size: bigint
}): bigint => {
  const proofWeight =
    weight.proof_size * EVM_GAS_PER_PROOF_BYTE * EVM_GAS_TO_WEIGHT

  return proofWeight > weight.ref_time ? proofWeight : weight.ref_time
}

export const getPermitGasFromWeight = (weight: bigint): bigint => {
  return clampBigInt(weight / EVM_GAS_TO_WEIGHT, {
    min: EVM_MIN_GAS_LIMIT,
    max: EVM_MAX_GAS_LIMIT,
  })
}

export const getPermitGasLimit = (gas: bigint, weight: bigint): bigint => {
  const gasByWeight = weight / EVM_GAS_TO_WEIGHT
  const baseGasLimit = gasByWeight > gas ? gasByWeight : gas
  const gasLimitSurplus = (baseGasLimit * GAS_LIMIT_SURPLUS_PERCENT) / 100n

  return baseGasLimit + gasLimitSurplus
}

export const getPermitGasPrice = (gasPriceBase: bigint): bigint =>
  gasPriceBase + (gasPriceBase * GAS_PRICE_SURPLUS_PERCENT) / 100n
