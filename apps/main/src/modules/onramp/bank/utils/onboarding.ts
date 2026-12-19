import type {
  OnboardingResponse,
  OnboardingStage,
} from "@/modules/onramp/bank/config/schemas"
import {
  HbrApiError,
  HbrNetworkError,
  HbrResponseError,
} from "@/modules/onramp/bank/utils/hbrErrors"

type Rail = OnboardingResponse["rails"]["usd"]
type Link = OnboardingResponse["links"]["kyc"]

/**
 * Whether the off-ramp rail can be used: `rails` ONLY (API doc 2 step 5),
 * never the onboarding `status`. The server sets `offrampAvailable` true only
 * when its gate is `ok`; both are required here, so a contradicting answer
 * reads closed.
 */
export const isRailOpen = (rail: Rail): boolean =>
  rail.offrampAvailable === true && rail.gate === "ok"

export const getOpenRails = (rails: OnboardingResponse["rails"]) => ({
  usd: isRailOpen(rails.usd),
  eur: isRailOpen(rails.eur),
})

/** What the verification screen says for a stage; it never opens a rail. */
export type StageView =
  | "action"
  | "review"
  | "notAvailableYet"
  | "rejected"
  | "paused"
  | "unknown"

export const getStageView = (stage: OnboardingStage): StageView => {
  switch (stage) {
    case "tos_pending":
    case "kyc_not_started":
    case "kyc_incomplete":
      return "action"
    case "kyc_under_review":
    case "endorsement_pending":
      return "review"
    case "active":
      return "notAvailableYet"
    case "kyc_rejected":
      return "rejected"
    case "customer_paused":
      return "paused"
    default:
      return "unknown"
  }
}

/** How a failed call is shown. A read may be repeated; nothing here is "failed". */
export type BankErrorKind =
  | "signedOut"
  | "support"
  | "rateLimited"
  | "unavailable"
  | "unknown"

export const classifyBankError = (error: unknown): BankErrorKind => {
  if (error instanceof HbrNetworkError) return "unavailable"
  if (!(error instanceof HbrApiError)) return "unknown"
  if (error.status === 401) return "signedOut"
  if (error.status === 429) return "rateLimited"
  if (
    error.code === "customer_conflict" ||
    error.code === "customer_link_missing"
  )
    return "support"
  if (error.status === 502 || error.status === 503) return "unavailable"
  return "unknown"
}

export type OnboardingStep =
  | { kind: "loading" }
  | { kind: "error"; error: BankErrorKind }
  | { kind: "chooseType" }
  | { kind: "bind" }
  | {
      kind: "verify"
      stage: OnboardingStage
      view: StageView
      links: { kyc: Link; tos: Link }
      rateLimited: boolean
      /** The email screen replaces the hosted links (see `needsEmail`). */
      needsEmail: boolean
      /**
       * After a refusal the user may go on to the hosted links (see
       * `canSkipEmail`). The button and the skip both read this one flag.
       */
      emailSkippable: boolean
    }
  | { kind: "ready"; rails: { usd: boolean; eur: boolean } }

/**
 * Whether the email screen is shown (API doc 2 step 5, 4 onboarding): ONLY
 * when the read says `emailOnFile: false` (`true` skips it, `null` shows no
 * form), and then in the two places the reference names: before the hosted
 * links ("Continue with Bridge"), and where a rail's gate reads
 * `email_required` after KYC. The gate alone never shows the form: it cannot
 * see the stored customer type, so it can read `email_required` while
 * `emailOnFile` is `null`.
 */
export const needsEmail = (data: OnboardingResponse): boolean =>
  data.emailOnFile === false &&
  (getStageView(data.status) === "action" || hasEmailRequiredGate(data))

const hasEmailRequiredGate = (data: OnboardingResponse): boolean =>
  data.rails.usd.gate === "email_required" ||
  data.rails.eur.gate === "email_required"

/**
 * Whether a refused email may be skipped for the hosted links (API doc 4,
 * POST /v1/customers/me/email: after a refusal "the user can continue to the
 * hosted links and add the email at the email_required step"; owner decision
 * 2026-11-30: the email stays required, so "Skip for now" appears only after a
 * refusal, see `BankEmail`): only before the hosted links (an action stage)
 * and only while no rail gate reads `email_required`, where it is mandatory.
 * Where a gate reads it, Bridge needs only the email, so the
 * links are not the next step and the form stays, in any stage (the stage can
 * still be `kyc_incomplete`, API doc 4 onboarding: "branch on the gate, not on
 * the stage").
 */
export const canSkipEmail = (data: OnboardingResponse): boolean =>
  getStageView(data.status) === "action" && !hasEmailRequiredGate(data)

/**
 * The onboarding screen, derived from the latest onboarding read only (API doc
 * 2: "the UI decides what to show from the response, never from what it did
 * last"). A failed latest read wins over older data, except a 429 on the
 * verification screen, which keeps the screen and backs off.
 */
export const deriveOnboardingStep = (query: {
  data: OnboardingResponse | undefined
  error: unknown
}): OnboardingStep => {
  const { data, error } = query
  if (error && error instanceof HbrApiError) {
    if (error.status === 404 && error.code === "customer_not_found")
      return { kind: "chooseType" }
  }
  const rateLimited = classifyBankError(error) === "rateLimited"
  if (error && !(rateLimited && data)) {
    return { kind: "error", error: classifyBankError(error) }
  }
  if (!data) return { kind: "loading" }
  if (!data.bound) return { kind: "bind" }

  const rails = getOpenRails(data.rails)
  if (!rateLimited && (rails.usd || rails.eur)) return { kind: "ready", rails }

  return {
    kind: "verify",
    stage: data.status,
    view: getStageView(data.status),
    links: data.links,
    rateLimited,
    needsEmail: needsEmail(data),
    emailSkippable: canSkipEmail(data),
  }
}

// ---- The email (API doc 4, POST /v1/customers/me/email) -----------------

// Format (Cf), surrogate (Cs), private-use (Co), unassigned (Cn), control (Cc)
// and every separator (Z, which includes the space): the server refuses all of
// them in an email (customerRoutes C11), so the form refuses them first.
const EMAIL_FORBIDDEN = /[\s\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\p{Z}]/u

/**
 * The server's rule for an email (API doc 4): after the trim, 3 to 254
 * characters, exactly one "@" with text on both sides, none of the characters
 * above, and not the text `refund_to_sender` in any case. What the user typed
 * (trimmed, nothing else changed) is what is sent.
 */
export const isValidEmail = (raw: string): boolean => {
  const email = raw.trim()
  if (email.length < 3 || email.length > 254) return false
  if (EMAIL_FORBIDDEN.test(email)) return false
  if (email.toLowerCase().includes("refund_to_sender")) return false
  const parts = email.split("@")
  return parts.length === 2 && parts[0] !== "" && parts[1] !== ""
}

/**
 * How a failed email call is shown (API doc 4). Only `email_uncertain`, a
 * missing answer and an unreadable success are "checking": the email may be
 * set, and sending again is safe (the server reads Bridge first). None reads
 * "failed". The screen re-reads onboarding after every outcome.
 */
export type SetEmailErrorKind =
  | "invalid"
  | "inUse"
  | "rejected"
  | "alreadySet"
  | "inProgress"
  | "refused"
  | "uncertain"
  | BankErrorKind

export const classifySetEmailError = (error: unknown): SetEmailErrorKind => {
  if (error instanceof HbrNetworkError || error instanceof HbrResponseError)
    return "uncertain"
  if (error instanceof HbrApiError) {
    switch (error.code) {
      case "bad_request":
      case "email_invalid":
        return "invalid"
      case "email_in_use":
        return "inUse"
      case "email_rejected":
        return "rejected"
      case "email_already_set":
        return "alreadySet"
      case "email_update_in_progress":
        return "inProgress"
      case "bridge_refused":
        return "refused"
      case "email_uncertain":
        return "uncertain"
    }
  }
  return classifyBankError(error)
}

/**
 * How a failed `POST /v1/customers` is shown (API doc 4). None reads
 * "failed": `uncertain` and `notSentMayExist` may already have created the
 * customer, and repeating the same create converges on it.
 */
export type CreateCustomerErrorKind =
  | "typeConflict"
  | "needsSupport"
  | "uncertain"
  | "notSentMayExist"
  | "notSent"
  | BankErrorKind

export const classifyCreateCustomerError = (
  error: unknown,
): CreateCustomerErrorKind => {
  if (error instanceof HbrNetworkError) return "uncertain"
  if (error instanceof HbrApiError) {
    if (error.code === "customer_type_conflict") return "typeConflict"
    if (error.code === "customer_create_needs_support") return "needsSupport"
    if (error.code === "onboarding_uncertain") return "uncertain"
    if (error.status === 503 && error.code === "bridge_unavailable")
      return "notSentMayExist"
    if (error.status === 503 && error.code === "unavailable") return "notSent"
  }
  return classifyBankError(error)
}
