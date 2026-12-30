import { QueryClient } from "@tanstack/react-query"
import { describe, expect, it, vi } from "vitest"

import { type AnyPapiTx } from "@/modules/transactions/types"
import { type TProviderContext } from "@/providers/rpcProvider"

import { getDryRunError } from "./dryRun"

vi.mock("@/providers/rpcProvider", () => ({}))
vi.mock("@/api/aave", () => ({}))
vi.mock("@/api/spotPrice", () => ({}))
vi.mock(
  "@/modules/transactions/review/ReviewTransactionJsonView/ReviewTransactionJsonView.utils",
  () => ({}),
)

const ADDRESS = "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY"

const binding = {
  type: "EVMAccounts",
  value: { type: "bind_evm_address", value: undefined },
}
const call = { type: "EVM", value: { type: "call", value: {} } }
const batch = (calls: unknown[]) =>
  ({
    decodedCall: {
      type: "Utility",
      value: { type: "batch_all", value: { calls } },
    },
    signSubmitAndWatch: vi.fn(),
  }) as unknown as AnyPapiTx

const succeeded = {
  success: true,
  value: { execution_result: { success: true } },
}

const refused = {
  success: true,
  value: {
    execution_result: { success: false, value: { error: { type: "Module" } } },
  },
}

const setup = ({
  readLink = async () => undefined,
  result = succeeded,
}: {
  readLink?: () => Promise<string | undefined>
  result?: unknown
} = {}) => {
  const dryRunCall = vi.fn().mockResolvedValue(result)
  const rpc = {
    isReady: true,
    queryClient: new QueryClient(),
    dryRunErrorDecoder: {
      parseError: async () => ({ name: "EVM.BalanceLow" }),
    },
    papi: {
      apis: {
        DryRunApi: { dry_run_call: dryRunCall },
        EvmAccountsApi: { bound_account_id: readLink },
      },
      tx: {
        Utility: {
          batch_all: ({ calls }: { calls: unknown[] }) => batch(calls),
        },
        EVMAccounts: { bind_evm_address: () => ({ decodedCall: binding }) },
      },
    },
  } as unknown as TProviderContext
  return { rpc, getDryRunCall: () => dryRunCall.mock.calls[0]?.[1] }
}

describe("getDryRunError", () => {
  it("dry-runs an unlinked account's EVM calls with the binding first", async () => {
    const { rpc, getDryRunCall } = setup()
    await getDryRunError(rpc, ADDRESS, batch([call, call]))
    expect(getDryRunCall()).toEqual(batch([binding, call, call]).decodedCall)
  })

  it("leaves a linked account's transaction unchanged", async () => {
    const { rpc, getDryRunCall } = setup({ readLink: async () => ADDRESS })
    await getDryRunError(rpc, ADDRESS, batch([call, call]))
    expect(getDryRunCall()).toEqual(batch([call, call]).decodedCall)
  })

  it("does not bind twice when the batch already starts with the binding", async () => {
    const { rpc, getDryRunCall } = setup()
    await getDryRunError(rpc, ADDRESS, batch([binding, call]))
    expect(getDryRunCall()).toEqual(batch([binding, call]).decodedCall)
  })

  it("still returns a real failure of an unlinked account", async () => {
    const { rpc } = setup({ result: refused })
    expect(await getDryRunError(rpc, ADDRESS, batch([call]))).toEqual({
      name: "EVM.BalanceLow",
    })
  })

  it("dry-runs the transaction as it is when the link can't be read", async () => {
    const { rpc, getDryRunCall } = setup({
      readLink: () => Promise.reject(new Error("offline")),
    })
    await getDryRunError(rpc, ADDRESS, batch([call]))
    expect(getDryRunCall()).toEqual(batch([call]).decodedCall)
  })
})
