import { describe, expect, it, vi } from "vitest"

import { getEvmTxIntentId } from "@/modules/transactions/utils/evmIntent"

vi.mock("@/modules/transactions/utils/tx", () => ({}))
vi.mock("@/states/transactions", () => ({}))

const ev = (index: number, type: string, name: string, value: unknown) => ({
  phase: { type: "ApplyExtrinsic", value: index },
  event: { type, value: { type: name, value } },
})

const events = [
  ev(2, "Intent", "IntentSubmitted", { id: 7n }),
  ev(2, "Ethereum", "Executed", { transaction_hash: "0xa" }),
  ev(3, "Intent", "IntentSubmitted", { id: 8n }),
  ev(3, "Ethereum", "Executed", { transaction_hash: "0xb" }),
  ev(4, "Ethereum", "Executed", { transaction_hash: "0xc" }),
]

describe("getEvmTxIntentId", () => {
  it("picks the intent of its own transaction, not another one's", () => {
    expect(getEvmTxIntentId(events, "0xa")).toBe("7")
    expect(getEvmTxIntentId(events, "0xb")).toBe("8")
  })

  it("is null when the transaction placed no intent or isn't in the block", () => {
    expect(getEvmTxIntentId(events, "0xc")).toBeNull()
    expect(getEvmTxIntentId(events, "0xd")).toBeNull()
  })
})
