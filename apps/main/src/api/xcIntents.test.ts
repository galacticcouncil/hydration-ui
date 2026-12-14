import {
  DESTINATION_ASSETS,
  XcIntentsClient,
} from "@galacticcouncil/xc-intents"
import { QueryClient } from "@tanstack/react-query"
import { describe, expect, it, vi } from "vitest"

import { xcIntentsRecipientQuery } from "@/api/xcIntents"

vi.mock("@/providers/rpcProvider", () => ({}))

const clientRejecting = (error: unknown) =>
  ({
    validateRecipient: () => Promise.reject(error),
  }) as unknown as XcIntentsClient

const validate = (client: XcIntentsClient, recipient = "alice.near") =>
  new QueryClient({
    defaultOptions: { queries: { retry: false } },
  }).fetchQuery(
    xcIntentsRecipientQuery(client, DESTINATION_ASSETS.NEAR, recipient),
  )

describe("xcIntentsRecipientQuery", () => {
  it("is true when the router accepts the recipient", async () => {
    const client = {
      validateRecipient: () => Promise.resolve(),
    } as unknown as XcIntentsClient

    await expect(validate(client)).resolves.toBe(true)
  })

  it.each([
    "nobody.near is no NEAR account: intents.near would keep the NEAR",
    "Bad! is no NEAR account id",
    "Shielded address zs1abc is not deliverable",
    "intents-router.hydration-whm.near has no UTXO route for nep141:x",
    "zec.withdraw takes t1 / t3 addresses, not bc1q",
    "zec.withdraw rejects t1abc: near view zec.withdraw.path_of: invalid",
    'zec.withdraw rejects t1abc: near rpc CONTRACT_EXECUTION_ERROR: "panic"',
  ])("is false when the router rejects: %s", async (message) => {
    await expect(validate(clientRejecting(new Error(message)))).resolves.toBe(
      false,
    )
  })

  it.each([
    new TypeError("Failed to fetch"),
    new Error("near rpc 503: Service Unavailable"),
    new Error('near rpc TIMEOUT_ERROR: "timeout"'),
    new Error("zec.withdraw rejects t1abc: near rpc 502: Bad Gateway"),
  ])("fails, not false, when the check cannot reach NEAR: %s", async (err) => {
    await expect(validate(clientRejecting(err))).rejects.toBe(err)
  })
})
