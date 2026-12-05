import {
  Alert,
  Button,
  Flex,
  FormField,
  Input,
  LoadingButton,
  ModalBody,
  ModalFooter,
  Separator,
  Stack,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { FC, FormEvent, useState } from "react"
import { useTranslation } from "react-i18next"

import { BankStepShell } from "@/modules/onramp/bank/components/BankStepShell"
import {
  useHbrActionInFlight,
  useHbrSetEmail,
} from "@/modules/onramp/bank/hooks/useHbr"
import {
  classifySetEmailError,
  isValidEmail,
  type SetEmailErrorKind,
} from "@/modules/onramp/bank/utils/onboarding"

type BankEmailProps = {
  h160: string
  /**
   * Before the hosted links: go on to them without an email, offered only
   * after Bridge refused the email (owner decision 2026-11-30: the email stays
   * required; API doc 4, POST email: after a refusal "the user can continue to
   * the hosted links and add the email at the email_required step"). Absent
   * where the email is mandatory (a rail's gate reads `email_required`), and
   * then the screen is Figma's follow-up after Bridge's review.
   */
  onContinue?: () => void
}

// The refusals after which the user may go on without the email.
const REFUSALS: readonly SetEmailErrorKind[] = ["inUse", "rejected", "refused"]

/**
 * API doc 2 step 5: shown by the onboarding step only while the read says
 * `emailOnFile: false` (`needsEmail`), before the hosted links or where a rail
 * reads `email_required`. Figma "Add your email" (Wallet Redesign, S03 → S04,
 * and "After S06 · Email still missing"): title and description in the modal
 * header, the field alone in the body, and the two-button footer. The email
 * lives in this form's state and the mutation's variables, in memory only: it
 * is not logged (the mutation key is under the sensitive HBR root), not stored
 * and not put in a URL. Onboarding is read again after every outcome, and the
 * screen leaves on its own once that read says `emailOnFile: true`.
 */
export const BankEmail: FC<BankEmailProps> = ({ h160, onContinue }) => {
  const { t } = useTranslation(["onramp"])
  const setEmailCall = useHbrSetEmail(h160)
  const inFlight = useHbrActionInFlight(h160, "setEmail")
  const required = !onContinue

  return (
    <BankStepShell
      title={t("bank.email.title")}
      description={t(
        required ? "bank.email.descriptionRequired" : "bank.email.description",
      )}
      step="verify"
    >
      <BankEmailForm
        required={required}
        pending={inFlight.pending}
        error={
          setEmailCall.isError
            ? classifySetEmailError(setEmailCall.error)
            : null
        }
        onSubmit={(email) => {
          // One POST at a time: a second click before the re-render sends
          // nothing. The server trims and changes nothing else: what was typed
          // is sent.
          if (inFlight.isFree()) setEmailCall.mutate(email)
        }}
        onSkip={onContinue}
      />
    </BankStepShell>
  )
}

type BankEmailFormProps = {
  /** Figma "Email still missing": no skip, "Save email". */
  required: boolean
  pending: boolean
  error: SetEmailErrorKind | null
  onSubmit: (email: string) => void
  /**
   * "Skip for now": offered only after a refusal (`REFUSALS`), never before
   * the first answer and never where the email is mandatory.
   */
  onSkip?: () => void
}

/** The body and footer of "Add your email", under the caller's modal header. */
export const BankEmailForm: FC<BankEmailFormProps> = ({
  required,
  pending,
  error,
  onSubmit,
  onSkip,
}) => {
  const { t } = useTranslation(["onramp"])
  const [email, setEmail] = useState("")
  const [invalid, setInvalid] = useState(false)
  const canSkip =
    !required && !!onSkip && !pending && !!error && REFUSALS.includes(error)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!isValidEmail(email)) return setInvalid(true)
    setInvalid(false)
    onSubmit(email)
  }

  return (
    <form
      style={{
        display: "flex",
        flexDirection: "column",
        flex: 1,
        minHeight: 0,
      }}
      onSubmit={submit}
      noValidate
    >
      <ModalBody>
        <Stack gap="m">
          <FormField
            label={t("bank.email.label")}
            error={invalid ? t("bank.email.error.invalid") : undefined}
          >
            <Input
              type="email"
              inputMode="email"
              autoComplete="email"
              spellCheck={false}
              placeholder={t("bank.email.placeholder")}
              value={email}
              isError={invalid}
              disabled={pending}
              onChange={(e: { target: { value: string } }) => {
                setEmail(e.target.value)
                setInvalid(false)
              }}
            />
          </FormField>
          {pending ? (
            <Text fs="p4" color={getToken("text.medium")} aria-live="polite">
              {t("bank.email.saving")}
            </Text>
          ) : (
            error && (
              <Alert
                variant={error === "uncertain" ? "info" : "warning"}
                description={t(`bank.email.error.${error}`)}
              />
            )
          )}
        </Stack>
      </ModalBody>
      <Separator />
      <ModalFooter>
        <Flex gap="m" width="100%" justify={canSkip ? "space-between" : "end"}>
          {canSkip && (
            <Button
              type="button"
              size="large"
              variant="tertiary"
              onClick={onSkip}
            >
              {t("bank.email.continue")}
            </Button>
          )}
          <LoadingButton
            type="submit"
            size="large"
            // Figma: the follow-up and the saving state use one full-width
            // medium button; with "Skip for now" it is the compact primary.
            variant={required || pending ? "secondary" : "primary"}
            loadingVariant="secondary"
            width={required || pending ? "100%" : undefined}
            minWidth={["120px", null, "170px"]}
            isLoading={pending}
            disabled={pending || !email.trim()}
          >
            {pending
              ? t("bank.email.savingCta")
              : t(required ? "bank.email.ctaRequired" : "bank.email.cta")}
          </LoadingButton>
        </Flex>
      </ModalFooter>
    </form>
  )
}
