import { describe, expect, it } from "vitest"

import { buildFixtureOnboarding } from "@/modules/onramp/bank/config/fixtures"
import { onboardingResponseSchema } from "@/modules/onramp/bank/config/schemas"
import {
  HbrApiError,
  HbrNetworkError,
} from "@/modules/onramp/bank/utils/hbrErrors"
import {
  classifyCreateCustomerError,
  classifySetEmailError,
  deriveOnboardingStep,
  isRailOpen,
  isValidEmail,
  needsEmail,
} from "@/modules/onramp/bank/utils/onboarding"

const read = (args: {
  status: string
  gate: string
  bound?: boolean
  emailOnFile?: boolean | null
}) =>
  onboardingResponseSchema.parse(
    buildFixtureOnboarding({
      type: "individual",
      bound: args.bound ?? true,
      status: args.status,
      gate: args.gate,
      emailOnFile: args.emailOnFile,
    }),
  )

describe("rail gating reads rails only", () => {
  it("an active stage with closed rails is not ready", () => {
    const step = deriveOnboardingStep({
      data: read({ status: "active", gate: "customer_not_active" }),
      error: null,
    })
    expect(step.kind).toBe("verify")
  })

  it("open rails are ready whatever the stage says", () => {
    const step = deriveOnboardingStep({
      data: read({ status: "tos_pending", gate: "ok" }),
      error: null,
    })
    expect(step).toEqual({ kind: "ready", rails: { usd: true, eur: true } })
  })

  it("offrampAvailable without gate ok reads closed", () => {
    expect(
      isRailOpen({ offrampAvailable: true, readable: true, gate: "drift" }),
    ).toBe(false)
    expect(
      isRailOpen({ offrampAvailable: false, readable: true, gate: "ok" }),
    ).toBe(false)
  })

  it("one open rail is enough, and says which", () => {
    const data = read({ status: "active", gate: "ok" })
    data.rails.eur = { offrampAvailable: false, readable: true, gate: "x" }
    expect(deriveOnboardingStep({ data, error: null })).toEqual({
      kind: "ready",
      rails: { usd: true, eur: false },
    })
  })
})

describe("onboarding step", () => {
  it("no customer yet asks for the account type", () => {
    const error = new HbrApiError(404, "customer_not_found")
    expect(deriveOnboardingStep({ data: undefined, error }).kind).toBe(
      "chooseType",
    )
  })

  it("an unbound customer asks for the wallet link, even with open rails", () => {
    const data = read({ status: "active", gate: "ok", bound: false })
    expect(deriveOnboardingStep({ data, error: null }).kind).toBe("bind")
  })

  it("an unknown stage shows the unknown copy and no ready screen", () => {
    const data = onboardingResponseSchema.parse({
      ...buildFixtureOnboarding({
        type: "individual",
        bound: true,
        status: "brand_new_stage",
        gate: "endorsement_absent",
      }),
    })
    expect(deriveOnboardingStep({ data, error: null })).toMatchObject({
      kind: "verify",
      stage: "unknown",
      view: "unknown",
    })
  })

  it("a failed latest read wins over older data", () => {
    const data = read({ status: "active", gate: "ok" })
    const error = new HbrApiError(502, "bridge_unavailable")
    expect(deriveOnboardingStep({ data, error })).toEqual({
      kind: "error",
      error: "unavailable",
    })
  })

  it("a 429 keeps the verification screen and never reads ready", () => {
    const data = read({ status: "active", gate: "ok" })
    const error = new HbrApiError(429, "rate_limited")
    expect(deriveOnboardingStep({ data, error })).toMatchObject({
      kind: "verify",
      rateLimited: true,
    })
  })

  it("a customer conflict is a support case", () => {
    const error = new HbrApiError(409, "customer_conflict")
    expect(deriveOnboardingStep({ data: undefined, error })).toEqual({
      kind: "error",
      error: "support",
    })
  })
})

describe("customer create errors never read failed", () => {
  it.each([
    [new HbrNetworkError(), "uncertain"],
    [new HbrApiError(502, "onboarding_uncertain"), "uncertain"],
    [new HbrApiError(503, "bridge_unavailable"), "notSentMayExist"],
    [new HbrApiError(503, "unavailable"), "notSent"],
    [new HbrApiError(409, "customer_type_conflict"), "typeConflict"],
    [new HbrApiError(409, "customer_create_needs_support"), "needsSupport"],
  ] as const)("%s -> %s", (error, kind) => {
    expect(classifyCreateCustomerError(error)).toBe(kind)
  })
})

describe("the email screen: emailOnFile false, in the two places the reference names", () => {
  it.each([
    // before "Continue with Bridge": every stage whose view is the action
    ["tos_pending", "endorsement_absent", false, true],
    ["kyc_not_started", "endorsement_absent", false, true],
    ["kyc_incomplete", "endorsement_absent", false, true],
    // after KYC, where a rail reads email_required
    ["active", "email_required", false, true],
    ["kyc_under_review", "email_required", false, true],
    // true skips the screen; null shows no form
    ["tos_pending", "endorsement_absent", true, false],
    ["tos_pending", "endorsement_absent", null, false],
    ["active", "email_required", true, false],
    // the gate alone never shows the form (the stored type can differ)
    ["active", "email_required", null, false],
    ["kyc_incomplete", "email_required", null, false],
    // false but neither place: a review, another gate
    ["kyc_under_review", "endorsement_pending", false, false],
    ["active", "customer_not_active", false, false],
  ] as const)(
    "%s / gate %s / emailOnFile %s -> form %s",
    (status, gate, emailOnFile, shows) => {
      const data = read({ status, gate, emailOnFile })
      expect(needsEmail(data)).toBe(shows)
      expect(deriveOnboardingStep({ data, error: null })).toMatchObject({
        kind: "verify",
        needsEmail: shows,
      })
    },
  )

  it("a missing or odd emailOnFile reads null: no form", () => {
    const base = buildFixtureOnboarding({
      type: "individual",
      bound: true,
      status: "tos_pending",
      gate: "endorsement_absent",
    })
    const { emailOnFile: _drop, ...without } = base
    expect(onboardingResponseSchema.parse(without).emailOnFile).toBeNull()
    expect(
      onboardingResponseSchema.parse({ ...base, emailOnFile: "no" })
        .emailOnFile,
    ).toBeNull()
  })

  it("an open rail is ready: no email screen even if the flag says false", () => {
    const data = read({ status: "active", gate: "ok", emailOnFile: false })
    expect(deriveOnboardingStep({ data, error: null }).kind).toBe("ready")
  })
})

describe("isValidEmail is the server's rule (API doc 4, C11)", () => {
  const longEmail = (length: number) => `${"a".repeat(length - 6)}@b.org`

  it.each([
    "a@b",
    "holder@example.org",
    "  holder@example.org  ",
    "Holder+tag@Example.ORG",
    longEmail(254),
  ])("accepts %j", (email) => {
    expect(isValidEmail(email)).toBe(true)
  })

  it.each([
    ["", "empty"],
    ["ab", "under 3 characters"],
    [longEmail(255), "over 254 characters"],
    ["a@", "nothing after the @"],
    ["@b", "nothing before the @"],
    ["abc", "no @"],
    ["a@@b", "two @"],
    ["a@b@c", "two @"],
    ["a b@c.d", "a space"],
    ["a\u{a0}b@c.d", "a no-break space"],
    ["a\u{200b}@c.d", "a zero-width space (format)"],
    ["a\u{7}@c.d", "a control character"],
    ["a\u{d800}@c.d", "a lone surrogate"],
    ["a\u{e000}@c.d", "a private-use character"],
    ["a\u{378}@c.d", "an unassigned character"],
    ["refund_to_sender@example.org", "refund_to_sender"],
    ["x@REFUND_To_Sender.org", "refund_to_sender in any case"],
  ])("refuses %j (%s)", (email) => {
    expect(isValidEmail(email)).toBe(false)
  })
})

describe("email errors: only the unobserved ones read checking", () => {
  it.each([
    [new HbrNetworkError(), "uncertain"],
    [new HbrApiError(502, "email_uncertain"), "uncertain"],
    [new HbrApiError(400, "email_invalid"), "invalid"],
    [new HbrApiError(400, "bad_request"), "invalid"],
    [new HbrApiError(409, "email_in_use"), "inUse"],
    [new HbrApiError(422, "email_rejected"), "rejected"],
    [new HbrApiError(409, "email_already_set"), "alreadySet"],
    [new HbrApiError(409, "email_update_in_progress"), "inProgress"],
    [new HbrApiError(502, "bridge_refused"), "refused"],
    [new HbrApiError(502, "bridge_unavailable"), "unavailable"],
    [new HbrApiError(503, "bridge_unavailable"), "unavailable"],
    [new HbrApiError(409, "customer_conflict"), "support"],
    [new HbrApiError(429, "rate_limited"), "rateLimited"],
    [new HbrApiError(401, "unauthorized"), "signedOut"],
    [new HbrApiError(500, "something_new"), "unknown"],
  ] as const)("%s -> %s", (error, kind) => {
    expect(classifySetEmailError(error)).toBe(kind)
  })
})
