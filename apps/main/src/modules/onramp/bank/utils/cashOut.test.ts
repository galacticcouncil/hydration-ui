import { describe, expect, it, vi } from "vitest"

vi.mock("@galacticcouncil/web3-connect", () => ({
  isEthereumSigner: () => true,
}))

import onrampCopy from "@/i18n/locales/en/onramp.json"
import {
  buildFixtureQuote,
  FIXTURE_DEMO_RAMP_WALK,
  FIXTURE_QUOTE,
  FIXTURE_RAMP_BUILT,
  FIXTURE_RAMP_LIST,
  fixtureDemoTx,
} from "@/modules/onramp/bank/config/fixtures"
import { RAMP_STATUSES } from "@/modules/onramp/bank/config/schemas"
import {
  classifyCashOutError,
  getCashOutAccounts,
  getLitStages,
  getLocalSendView,
  getPayoutLimitView,
  reportRedeemHash,
  showsLocalChecking,
} from "@/modules/onramp/bank/utils/cashOut"
import {
  buildCashOutTransaction,
  FixtureCashOutRefusal,
  isFixtureCashOut,
} from "@/modules/onramp/bank/utils/cashOutTransaction"
import {
  HbrApiError,
  HbrNetworkError,
  HbrTimeoutError,
} from "@/modules/onramp/bank/utils/hbrErrors"
import type { HbrService } from "@/modules/onramp/bank/utils/hbrService"

const A = "0x00000000000000000000000000000000000000a1"
const tx = (data: string) => ({
  chainId: 222222,
  from: A,
  to: "0x00000000000000000000000000000000000000b2",
  data,
  value: "0x0",
})

describe("build and quote refusals", () => {
  it("503 ramp_build_unavailable is permanent: not available", () => {
    expect(
      classifyCashOutError(
        new HbrApiError(503, "ramp_build_unavailable"),
        "build",
      ),
    ).toEqual({ kind: "notAvailable" })
    expect(
      classifyCashOutError(
        new HbrApiError(503, "ramp_build_unavailable"),
        "quote",
      ),
    ).toEqual({ kind: "notAvailable" })
  })
  it("409 ramp_pending names the ramp and its validUntil", () => {
    const e = new HbrApiError(409, "ramp_pending", {
      error: "ramp_pending",
      ramp: { id: "r1" },
      validUntil: "2026-10-22T12:30:00.000Z",
    })
    expect(classifyCashOutError(e, "build")).toEqual({
      kind: "pending",
      rampId: "r1",
      validUntil: "2026-10-22T12:30:00.000Z",
    })
  })
  it("rampRecorded unknown, or a build with no answer, is never 'nothing recorded'", () => {
    for (const e of [
      new HbrApiError(503, "ramp_record_failed", { rampRecorded: "unknown" }),
      new HbrApiError(500, "internal", { rampRecorded: "unknown" }),
      new HbrNetworkError(),
      new HbrTimeoutError(60_000),
    ])
      expect(classifyCashOutError(e, "build")).toEqual({
        kind: "recordUnknown",
      })
  })
  it("codes the user can act on get their own copy; other 503s could not prepare", () => {
    expect(
      classifyCashOutError(new HbrApiError(422, "below_floor"), "quote").kind,
    ).toBe("below_floor")
    expect(
      classifyCashOutError(new HbrApiError(409, "la_inactive"), "build").kind,
    ).toBe("account")
    expect(
      classifyCashOutError(new HbrApiError(409, "psm_redeem_paused"), "build")
        .kind,
    ).toBe("paused")
    expect(
      classifyCashOutError(new HbrApiError(503, "psm_read_failed"), "build")
        .kind,
    ).toBe("couldNotPrepare")
    expect(
      classifyCashOutError(new HbrApiError(429, "rate_limited"), "build").kind,
    ).toBe("rateLimited")
    expect(
      classifyCashOutError(new HbrApiError(418, "brand_new"), "build").kind,
    ).toBe("unknown")
  })
})

describe("what the screen says", () => {
  it("payout limit: false promises nothing; minRefillSeconds is a lower bound", () => {
    expect(
      getPayoutLimitView({ refillNeeded: false, minRefillSeconds: "600" }),
    ).toEqual({ kind: "none" })
    expect(
      getPayoutLimitView({ refillNeeded: true, minRefillSeconds: null }),
    ).toEqual({ kind: "wait", minMinutes: null })
    expect(
      getPayoutLimitView({ refillNeeded: true, minRefillSeconds: "61" }),
    ).toEqual({ kind: "wait", minMinutes: 2 })
  })
  it("timeline: every ramp status is staged or off-timeline; only paid lights Paid", () => {
    for (const status of RAMP_STATUSES) {
      const lit = getLitStages(status)
      expect(lit).toBeGreaterThanOrEqual(0)
      expect(lit === 5).toBe(status === "paid")
    }
    expect(getLitStages("built")).toBe(1)
    expect(getLitStages("unknown")).toBe(0)
    expect(getLitStages("constructor")).toBe(0)
    expect(getLitStages("redeem_reverted")).toBe(0)
  })
  it("cash-out accounts: active with a known currency only", () => {
    const base = {
      externalAccountId: "e",
      accountType: null,
      last4: null,
      bankName: null,
    }
    expect(
      getCashOutAccounts([
        { ...base, id: "1", status: "active", currency: "usd" },
        { ...base, id: "2", status: "inactive", currency: "usd" },
        { ...base, id: "3", status: "unknown", currency: "eur" },
        { ...base, id: "4", status: "active", currency: "unknown" },
      ]).map((a) => a.id),
    ).toEqual(["1"])
  })
})

describe("local send state (rule 11)", () => {
  it("the redeem at the wallet with any outcome but a decline reads checking", () => {
    for (const s of [
      "claimed",
      "prompted",
      "failed",
      "sent",
      "succeeded",
      "reverted",
      "unknown",
    ] as const)
      expect(getLocalSendView("succeeded", s, true)).toBe("checking")
    expect(getLocalSendView("succeeded", "rejected", true)).toBe("declined")
    expect(getLocalSendView("succeeded", "refused", true)).toBe("notSent")
  })
  it("a redeem never presented is not sent; only an OBSERVED approve revert says it reverted", () => {
    expect(getLocalSendView(undefined, undefined, false)).toBe("none")
    expect(getLocalSendView(undefined, undefined, true)).toBe("notSent")
    expect(getLocalSendView("reverted", undefined, true)).toBe(
      "approvalReverted",
    )
    for (const s of [
      "claimed",
      "prompted",
      "failed",
      "sent",
      "unknown",
    ] as const)
      expect(getLocalSendView(s, undefined, true)).toBe("approvalChecking")
    expect(getLocalSendView("rejected", undefined, true)).toBe("declined")
  })

  it("the local label replaces built only", () => {
    expect(showsLocalChecking({ status: "built" }, "checking")).toBe(true)
    expect(showsLocalChecking({ status: "submitted" }, "checking")).toBe(false)
    expect(showsLocalChecking({ status: "built" }, "declined")).toBe(false)
  })
})

describe("the createTransaction input", () => {
  const prepared = {
    rampId: "r1",
    validUntil: "2026-10-22T12:30:00.000Z",
    approveTx: tx("0x095ea7b3"),
    redeemTx: tx("0xabcdef01"),
  }
  const copy = {
    approveStep: "a",
    redeemStep: "r",
    approveTitle: "a",
    redeemTitle: "r",
    toasts: { submitted: "s", success: "s" },
  }
  it("approve then redeem; only the redeem reports its hash and waits for the approve", () => {
    const onRedeemHash = vi.fn()
    const input = buildCashOutTransaction({
      prepared,
      sessionAddress: A,
      onRedeemHash,
      copy,
    })
    const steps = input.tx as { strictEvm: Record<string, unknown> }[]
    expect(steps).toHaveLength(2)
    expect(steps[0]!.strictEvm.prepared).toBe(prepared.approveTx)
    expect(steps[0]!.strictEvm.onMined).toBeUndefined()
    expect(steps[1]!.strictEvm.prepared).toBe(prepared.redeemTx)
    expect(steps[1]!.strictEvm.after).toBe(prepared.approveTx)
    expect(steps[1]!.strictEvm.onMined).toBe(onRedeemHash)
    expect(steps[1]!.strictEvm.notAfter).toBe(Date.parse(prepared.validUntil))
    expect(steps.every((s) => s.strictEvm.sessionAddress === A)).toBe(true)
  })
  it("no approve: the redeem alone, with no sequencing requirement", () => {
    const input = buildCashOutTransaction({
      prepared: { ...prepared, approveTx: null },
      sessionAddress: A,
      onRedeemHash: vi.fn(),
      copy,
    })
    const steps = input.tx as { strictEvm: Record<string, unknown> }[]
    expect(steps).toHaveLength(1)
    expect(steps[0]!.strictEvm.after).toBeNull()
  })
  it("invariant 2b: a fixture step (the zero address, or no calldata) is refused, on either step", () => {
    const demo = fixtureDemoTx(A)
    const cases = [
      { ...prepared, redeemTx: demo, approveTx: demo },
      { ...prepared, redeemTx: demo, approveTx: null },
      { ...prepared, approveTx: demo },
      { ...prepared, redeemTx: { ...prepared.redeemTx, data: "0x" } },
      { ...prepared, approveTx: { ...prepared.approveTx, to: demo.to } },
    ]
    for (const c of cases) {
      expect(isFixtureCashOut(c)).toBe(true)
      expect(() =>
        buildCashOutTransaction({
          prepared: c,
          sessionAddress: A,
          onRedeemHash: vi.fn(),
          copy,
        }),
      ).toThrow(FixtureCashOutRefusal)
    }
    // a build with a contract and calldata on both steps is not refused
    expect(isFixtureCashOut(prepared)).toBe(false)
  })
})

describe("report of the redeem hash", () => {
  const service = (answers: (() => Promise<unknown>)[]) => {
    const reportRamp = vi.fn(() => answers.shift()!())
    return {
      reportRamp,
      service: { forWallet: () => ({ reportRamp }) } as unknown as HbrService,
    }
  }
  const sleep = vi.fn(async () => undefined)
  it("repeats the SAME hash after no answer, a 5xx or a 429, a bounded number of times", async () => {
    const { service: s, reportRamp } = service([
      () => Promise.reject(new HbrNetworkError()),
      () => Promise.reject(new HbrApiError(429, "rate_limited")),
      () => Promise.resolve({}),
    ])
    await expect(
      reportRedeemHash({
        service: s,
        h160: A,
        rampId: "r1",
        txHash: "0xh",
        sleep,
      }),
    ).resolves.toBe("reported")
    expect(reportRamp.mock.calls).toEqual([
      ["r1", "0xh"],
      ["r1", "0xh"],
      ["r1", "0xh"],
    ])
    const { service: s2, reportRamp: r2 } = service([
      () => Promise.reject(new HbrApiError(503, "x")),
      () => Promise.reject(new HbrApiError(503, "x")),
      () => Promise.reject(new HbrApiError(503, "x")),
      () => Promise.resolve({}),
    ])
    await expect(
      reportRedeemHash({
        service: s2,
        h160: A,
        rampId: "r1",
        txHash: "0xh",
        sleep,
      }),
    ).resolves.toBe("notReported")
    expect(r2).toHaveBeenCalledTimes(3)
  })
  it("a 409 report_conflict is final", async () => {
    const { service: s, reportRamp } = service([
      () => Promise.reject(new HbrApiError(409, "report_conflict")),
    ])
    await expect(
      reportRedeemHash({
        service: s,
        h160: A,
        rampId: "r1",
        txHash: "0xh",
        sleep,
      }),
    ).resolves.toBe("refused")
    expect(reportRamp).toHaveBeenCalledTimes(1)
  })
})

// The fixture build (a demonstration since 2026-11-24, no longer a 503) is
// pinned in hbrService.test.ts.
describe("fixtures (testnet): quote from the server's formula", () => {
  it("the doc example comes out of the formula; below the floor is refused", () => {
    expect(buildFixtureQuote("25.5")).toEqual(FIXTURE_QUOTE)
    expect(buildFixtureQuote("2")).toBeNull()
  })

  it("bankAmount is the credited USDC cut to whole cents, never rounded up", () => {
    // 25.6 USDC: fee 0.012800, credited 25.587200: cut 25.58 (rounded 25.59).
    expect(buildFixtureQuote("25.6")?.quote).toMatchObject({
      bridgeCredited: "25587200",
      bankAmount: "25.58",
    })
    // 9.999 USDC: credited 9.994001 -> 9.99; a whole-dollar credit keeps 2 decimals.
    expect(buildFixtureQuote("9.999")?.quote.bankAmount).toBe("9.99")
    expect(buildFixtureQuote("100")?.quote.bankAmount).toBe("99.95")
    expect(buildFixtureQuote("2.002")?.quote.bankAmount).toBe("2.00")
  })
})

describe("fixture ramps carry the 5.1 label of their status (fix round 2, item 5)", () => {
  // API doc 5.1 rows, verbatim, for the statuses the fixtures use.
  const TABLE: Record<string, [string, string, string | null]> = {
    built: ["Prepared - not yet seen on chain", "pending", null],
    submitted: ["Checking", "pending", null],
    burn_observed: [
      "Redeemed on Hydration",
      "pending",
      "Waiting for the credit on Base.",
    ],
    payout_observed: [
      "Delivered to Bridge",
      "pending",
      "Waiting for Bridge to record the payout.",
    ],
    bridge_funds_received: ["Processing at Bridge", "pending", null],
    credited: [
      "Queued on Base",
      "pending",
      "A queue position is not a payout date.",
    ],
    bridge_payment_submitted: ["Bank payout submitted", "pending", null],
    paid: ["Paid", "success", null],
    redeem_reverted: [
      "Transaction reverted - nothing was redeemed",
      "neutral",
      null,
    ],
    expired: [
      "Expired - no redemption found",
      "neutral",
      "No redemption with this transaction's reference was found on Hydration before its deadline, and the transaction can no longer be used. If you approved HOLLAR for it, that approval stays in place unused; only a redeem you sign yourself can spend it.",
    ],
    unpayable: [
      "Needs attention",
      "attention",
      "The vault could not pay the payout address; the amount is held for it.",
    ],
  }
  it("every listed ramp, the built ramp and each step of the demonstration's walk read their own status's row", () => {
    for (const ramp of [
      FIXTURE_RAMP_BUILT,
      ...FIXTURE_RAMP_LIST,
      ...FIXTURE_DEMO_RAMP_WALK,
    ]) {
      const row = TABLE[ramp.status]
      expect(row, ramp.status).toBeDefined()
      expect([ramp.label, ramp.tone, ramp.detail]).toEqual(row)
    }
  })
  it("the 25.5 USDC listed ramp is `submitted` (the doc's GET /v1/ramps example), so it reads Checking", () => {
    expect(FIXTURE_RAMP_LIST[0]).toMatchObject({
      usdcAmount: "25500000",
      status: "submitted",
      label: "Checking",
    })
  })
})

describe("local Checking copy (advisor M1)", () => {
  it("is one state-neutral sentence, true for every local checking state, and keeps 'Do not send again'", () => {
    expect(
      (onrampCopy as unknown as Record<string, string>)[
        "bank.cashOut.localChecking.detail"
      ],
    ).toBe(
      "This cash-out is not confirmed yet. We are checking. Do not send again.",
    )
  })
})

describe("the address flag of the bank account (#157)", () => {
  it("409 external_account_address_invalid reads its own copy: fix or replace the account", () => {
    const view = classifyCashOutError(
      new HbrApiError(409, "external_account_address_invalid", {
        error: "external_account_address_invalid",
        nothingBroadcast: true,
      }),
      "build",
    )
    expect(view).toEqual({ kind: "addressInvalid" })
    expect(onrampCopy["bank.cashOut.error.addressInvalid"]).toMatch(
      /not valid.*Remove the account and add it again/,
    )
  })

  it("the same answer on the quote route", () => {
    expect(
      classifyCashOutError(
        new HbrApiError(409, "external_account_address_invalid"),
        "quote",
      ),
    ).toEqual({ kind: "addressInvalid" })
  })

  it("an absent flag is 503 external_account_unknown: could not prepare, try again (a read that failed)", () => {
    expect(
      classifyCashOutError(
        new HbrApiError(503, "external_account_unknown", {
          nothingBroadcast: true,
        }),
        "build",
      ),
    ).toEqual({ kind: "couldNotPrepare" })
  })

  it("an account whose address Bridge reports invalid is never offered for a cash-out", () => {
    const account = (status: string) =>
      ({
        id: status,
        externalAccountId: "e",
        status,
        currency: "usd",
        accountType: "us",
        last4: "1234",
        bankName: null,
      }) as Parameters<typeof getCashOutAccounts>[0][number]
    expect(
      getCashOutAccounts([
        account("active"),
        account("address_invalid"),
        account("inactive"),
        account("unknown"),
      ]).map((a) => a.id),
    ).toEqual(["active"])
  })
})
