import {
  Alert,
  Button,
  Flex,
  FormField,
  Input,
  LoadingButton,
  ModalBody,
  ModalFooter,
  Stack,
} from "@galacticcouncil/ui/components"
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
} from "@/modules/onramp/bank/utils/onboarding"

type BankEmailProps = {
  h160: string
  /**
   * Before the hosted links: go on to them without an email (API doc 4, POST
   * email: after a refusal "the user can continue to the hosted links and add
   * the email at the email_required step"). Absent where the links are not the
   * next step.
   */
  onContinue?: () => void
}

/**
 * API doc 2 step 5: shown by the onboarding step only while the read says
 * `emailOnFile: false` (`needsEmail`), before the hosted links or where a rail
 * reads `email_required`. Figma "Add your email" (Wallet Redesign, S03 → S04):
 * title and description in the modal header, the field alone in the body, and
 * the shared two-button footer below a full-width separator. The email lives
 * in this form's state and the mutation's variables, in memory only: it is not
 * logged (the mutation key is under the sensitive HBR root), not stored and
 * not put in a URL. Onboarding is read again after every outcome, and the
 * screen leaves on its own once that read says `emailOnFile: true`.
 */
// The refusals after which the reference lets the user go on without the email.
const REFUSALS = ["inUse", "rejected", "refused"]

export const BankEmail: FC<BankEmailProps> = ({ h160, onContinue }) => {
  const { t } = useTranslation(["onramp"])
  const [email, setEmail] = useState("")
  const [invalid, setInvalid] = useState(false)
  const setEmailCall = useHbrSetEmail(h160)
  const inFlight = useHbrActionInFlight(h160, "setEmail")

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!isValidEmail(email)) return setInvalid(true)
    setInvalid(false)
    // One POST at a time: a second click before the re-render sends nothing.
    if (!inFlight.isFree()) return
    // The server trims and changes nothing else: what was typed is sent.
    setEmailCall.mutate(email)
  }

  const error = setEmailCall.isError
    ? classifySetEmailError(setEmailCall.error)
    : null
  const canSkip = !!onContinue && !!error && REFUSALS.includes(error)

  return (
    <BankStepShell
      title={t("bank.email.title")}
      description={t("bank.email.description")}
      step="verify"
    >
      <form
        style={{
          display: "flex",
          flexDirection: "column",
          flex: 1,
          minHeight: 0,
        }}
        onSubmit={onSubmit}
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
                value={email}
                isError={invalid}
                onChange={(e: { target: { value: string } }) => {
                  setEmail(e.target.value)
                  setInvalid(false)
                }}
              />
            </FormField>
            {error && (
              <Alert
                variant={error === "uncertain" ? "info" : "warning"}
                description={t(`bank.email.error.${error}`)}
              />
            )}
          </Stack>
        </ModalBody>
        <ModalFooter>
          <Flex
            gap="m"
            width="100%"
            justify={canSkip ? "space-between" : "end"}
          >
            {canSkip && (
              <Button
                type="button"
                size="large"
                variant="tertiary"
                disabled={inFlight.pending}
                onClick={onContinue}
              >
                {t("bank.email.continue")}
              </Button>
            )}
            <LoadingButton
              type="submit"
              size="large"
              minWidth={["120px", null, "170px"]}
              isLoading={inFlight.pending}
              disabled={inFlight.pending}
            >
              {t("bank.email.cta")}
            </LoadingButton>
          </Flex>
        </ModalFooter>
      </form>
    </BankStepShell>
  )
}
