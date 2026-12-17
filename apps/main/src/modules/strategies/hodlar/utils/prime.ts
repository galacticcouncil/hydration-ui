import { Blake2256 } from "@polkadot-api/substrate-bindings"
import { Binary } from "polkadot-api"
import { encodeFunctionData, type Hex, zeroHash } from "viem"
import { z } from "zod/v4"

import type { Papi } from "@/api/rpcClient"
import {
  HODLAR_MANAGER_ABI,
  HODLAR_VAULT,
  LARK_GENESIS,
  STABLES,
} from "@/modules/strategies/hodlar/config/deployment"

const alice =
  "0xd43593c715fdd31c61141abd04a99fd6822c8558854ccde39a5684e7a56da27d"
const policy =
  "0xc805f2ceb768ae40c7b208853f6349c2623d5f2b8a864fc706ae6428bcda56c8"
const quote = z.object({
  genesis: z.literal(LARK_GENESIS),
  vault: z.literal(HODLAR_VAULT),
  signer: z.literal(alice),
  input: z.literal("1000"),
  output: z.string().regex(/^\d{1,6}(\.\d{1,6})?$/),
  deadline: z.number().int().positive(),
  call: z
    .string()
    .max(4096)
    .regex(/^0x([0-9a-f]{2})+$/),
})

export const parsePrimeQuote = (hash: string, value: unknown) => {
  const order = quote.parse(value)
  const ttl = order.deadline - Date.now() / 1000
  if (
    ttl <= 0 ||
    ttl > 900 ||
    Binary.toHex(Blake2256(Binary.fromHex(order.call))) !== hash
  )
    throw new Error("Invalid or expired HODLAR quote")
  return { ...order, hash }
}

// Independently rebuild the only allowed Lark batch. Neither a URL nor the
// board can supply an arbitrary call under the description shown to Alice.
export const primeInputs = (deadline: number) => {
  const mandate = (hash: Hex) =>
    encodeFunctionData({
      abi: HODLAR_MANAGER_ABI,
      functionName: "setMandate",
      args: [hash],
    })
  const swap = encodeFunctionData({
    abi: HODLAR_MANAGER_ABI,
    functionName: "executePlan",
    args: [
      0n,
      [
        {
          action: 6,
          asset: STABLES[0].address,
          other: "0x000000000000000000000000000000010000002b",
          amount: 1_000_000_000n,
          leverage: 0n,
          feeBudget: 0n,
        },
      ],
      33n,
      BigInt(deadline),
      policy,
    ],
  })
  return [mandate(policy), swap, mandate(zeroHash)]
}

export const loadPrimeQuote = async (papi: Papi, hash: string) => {
  if (!/^0x[0-9a-f]{64}$/.test(hash)) throw new Error("Invalid HODLAR hash")
  const response = await fetch(
    `https://hodlar.lark.hydration.cloud/api/prime/${hash}`,
    {
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    },
  )
  if (!response.ok) throw new Error("Unavailable HODLAR quote")
  const order = parsePrimeQuote(hash, await response.json())
  const calls = primeInputs(order.deadline).map((input, i) => {
    const call = papi.tx.EVM.call({
      source: "0xd43593c715fdd31c61141abd04a99fd6822c8558",
      target: HODLAR_VAULT,
      input: Binary.fromHex(input),
      value: [0n, 0n, 0n, 0n],
      gas_limit: i === 1 ? 3000000n : 500000n,
      max_fee_per_gas: [3000000n, 0n, 0n, 0n],
      max_priority_fee_per_gas: undefined,
      nonce: undefined,
      access_list: [],
      authorization_list: [],
    }).decodedCall
    return papi.tx.Dispatcher.dispatch_evm_call({ call }).decodedCall
  })
  const expected = await papi.tx.Utility.batch_all({ calls }).getEncodedData()
  if (Binary.toHex(expected) !== order.call)
    throw new Error("Unexpected HODLAR batch")
  return order
}
