import { Blake2256 } from "@polkadot-api/substrate-bindings"
import { Binary } from "polkadot-api"
import { decodeFunctionData, zeroHash } from "viem"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { Papi } from "@/api/rpcClient"
import {
  HODLAR_MANAGER_ABI,
  HODLAR_VAULT,
  LARK_GENESIS,
  STABLES,
} from "@/modules/strategies/hodlar/config/deployment"

import { loadPrimeQuote, parsePrimeQuote, primeInputs } from "./prime"

const now = Math.floor(Date.now() / 1000)
const quote = {
  genesis: LARK_GENESIS,
  vault: HODLAR_VAULT,
  signer: "0xd43593c715fdd31c61141abd04a99fd6822c8558854ccde39a5684e7a56da27d",
  input: "1000",
  output: "927.140548",
  deadline: now + 660,
  call: "0x0d02",
}
const hash = Binary.toHex(Blake2256(Binary.fromHex(quote.call)))

describe("Lark 0 HODLAR submission", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("binds the board response to the reviewed hash, network, signer, deployment and deadline", () => {
    expect(parsePrimeQuote(hash, quote)).toEqual({ ...quote, hash })
    for (const change of [
      { genesis: zeroHash },
      { signer: zeroHash },
      { vault: zeroHash },
      { input: "1001" },
      { call: "0x0d0300" },
      { call: "0x0d020" },
      { deadline: now },
      { deadline: now + 1000 },
    ])
      expect(() => parsePrimeQuote(hash, { ...quote, ...change })).toThrow()
  })

  it("does not fetch an arbitrary URL or accept unreviewed call data", async () => {
    const request = vi.fn()
    vi.stubGlobal("fetch", request)
    const papi = {} as Papi
    for (const id of ["", "0x1234", hash + "/..", "https://example.org"])
      await expect(loadPrimeQuote(papi, id)).rejects.toThrow(
        "Invalid HODLAR hash",
      )
    expect(request).not.toHaveBeenCalled()
    request.mockResolvedValueOnce(new Response(null, { status: 404 }))
    await expect(loadPrimeQuote(papi, hash)).rejects.toThrow("Unavailable")
    expect(request).toHaveBeenCalledWith(
      `https://hodlar.lark.hydration.cloud/api/prime/${hash}`,
      expect.objectContaining({
        credentials: "omit",
        redirect: "error",
        cache: "no-store",
      }),
    )
  })

  it("rejects a valid hash if the locally rebuilt SCALE batch differs", async () => {
    vi.stubGlobal("fetch", async () => Response.json(quote))
    const papi = {
      tx: {
        EVM: { call: () => ({ decodedCall: {} }) },
        Dispatcher: { dispatch_evm_call: () => ({ decodedCall: {} }) },
        Utility: {
          batch_all: () => ({
            getEncodedData: async () => Binary.fromHex("0x0102"),
          }),
        },
      },
    } as unknown as Papi
    await expect(loadPrimeQuote(papi, hash)).rejects.toThrow(
      "Unexpected HODLAR batch",
    )
  })

  it("only sets a temporary mandate, buys spot PRIME for 1,000 USDC and clears that mandate", () => {
    const [set, trade, clear] = primeInputs(quote.deadline).map((data) =>
      decodeFunctionData({ abi: HODLAR_MANAGER_ABI, data }),
    )
    expect(set?.functionName).toBe("setMandate")
    expect(set?.args[0]).not.toBe(zeroHash)
    expect(trade).toEqual({
      functionName: "executePlan",
      args: [
        0n,
        [
          {
            action: 6,
            asset: STABLES[0].address,
            other: "0x000000000000000000000000000000010000002B",
            amount: 1_000_000_000n,
            leverage: 0n,
            feeBudget: 0n,
          },
        ],
        33n,
        BigInt(quote.deadline),
        set?.args[0],
      ],
    })
    expect(clear).toEqual({ functionName: "setMandate", args: [zeroHash] })
  })
})
