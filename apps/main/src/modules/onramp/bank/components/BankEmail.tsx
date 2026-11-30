import {
  Alert,
  FormField,
  Input,
  LoadingButton,
  ModalBody,
  ModalFooter,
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
} from "@/modules/onramp/bank/utils/onboarding"

type BankEmailProps = {
  h160: string
}

/**
 * API doc 2 step 5: shown by the onboarding step only while the read says
 * `emailOnFile: false` (`needsEmail`), before the hosted links or where a rail
 * reads `email_required`. A minimal form on the existing components; the
 * designer restyles it. The email lives in this form's state and the
 * mutation's variables, in memory only: it is not logged (the mutation key is
 * under the sensitive HBR root), not stored and not put in a URL. Onboarding
 * is read again after every outcome, and the screen leaves on its own once
 * that read says `emailOnFile: true`.
 */
export const BankEmail: FC<BankEmailProps> = ({ h160 }) => {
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

  return (
    <BankStepShell title={t("bank.flow.verifyTitle")} step="verify">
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
            <Text fs="p2" fw={500} font="primary">
              {t("bank.email.title")}
            </Text>
            <Text fs="p5" color={getToken("text.medium")}>
              {t("bank.email.description")}
            </Text>
            <FormField label={t("bank.email.label")}>
              <Input
                type="email"
                inputMode="email"
                autoComplete="email"
                spellCheck={false}
                value={email}
                isError={invalid}
                onChange={(e: { target: { value: string } }) =>
                  setEmail(e.target.value)
                }
              />
            </FormField>
            {invalid && (
              <Alert
                variant="warning"
                description={t("bank.email.error.invalid")}
              />
            )}
            {error && (
              <Alert
                variant={error === "uncertain" ? "info" : "warning"}
                description={t(`bank.email.error.${error}`)}
              />
            )}
          </Stack>
        </ModalBody>
        <ModalFooter>
          <LoadingButton
            type="submit"
            size="large"
            width="100%"
            isLoading={inFlight.pending}
            disabled={inFlight.pending}
          >
            {t("bank.email.cta")}
          </LoadingButton>
        </ModalFooter>
      </form>
    </BankStepShell>
  )
}
