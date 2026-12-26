import Bank3D from "@galacticcouncil/ui/assets/images/Bank3D.webp"
import {
  Alert,
  CopyButton,
  Flex,
  Image,
  Separator,
  Stack,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { FC, Fragment } from "react"
import { useTranslation } from "react-i18next"

import type {
  DepositAsset,
  OnrampCurrency,
} from "@/modules/onramp/bank/config/schemas"
import {
  formatUsdcBaseUnits,
  getRailLabels,
} from "@/modules/onramp/bank/utils/onramp"

type Instructions = Record<string, string | string[] | undefined>

type BankDepositInstructionsProps = {
  currency: OnrampCurrency
  instructions: Instructions
  minimumDeposit: string | null
  /** The token the deposits arrive as (never derived from the currency). */
  asset: Exclude<DepositAsset, "unknown">
  /** The session's wallet the deposits go to (shown shortened in the notice). */
  wallet: string
}

// Display order of INSTRUCTION_FIELDS (onrampAccountView.mjs). The rails
// (paymentRails and the USD singular paymentRail) are one labelled row apart.
const FIELDS = [
  "bankName",
  "routingNumber",
  "accountNumber",
  "iban",
  "bic",
  "beneficiaryName",
  "accountHolderName",
  "bankAddress",
  "beneficiaryAddress",
] as const

/**
 * Rule 5: shown only as returned for a `ready` view, copied unchanged, with
 * currency and rail beside them. Not stored, not logged; the parent stops
 * rendering this as soon as a read is not `ready`. Figma D06: the bank
 * illustration, the notice, one row per field with its copy button, then
 * currency and rails side by side in the card's last cell.
 */
export const BankDepositInstructions: FC<BankDepositInstructionsProps> = ({
  currency,
  instructions,
  minimumDeposit,
  asset,
  wallet,
}) => {
  const { t } = useTranslation(["onramp"])
  const rails = instructions.paymentRails
  const single = instructions.paymentRail
  const railNames = getRailLabels([
    ...(Array.isArray(rails) ? rails : []),
    ...(typeof single === "string" ? [single] : []),
  ])
  const minimum = minimumDeposit ? formatUsdcBaseUnits(minimumDeposit) : null
  const shortWallet = `${wallet.slice(0, 6)}…${wallet.slice(-4)}`

  const details = [
    {
      key: "currency",
      label: t("bank.deposit.instructions.currency"),
      value: t(`bank.deposit.currency.${currency}`),
      data: undefined,
    },
    ...(railNames.length > 0
      ? [
          {
            key: "rails",
            label: t("bank.deposit.instructions.rails"),
            value: railNames.join(", "),
            data: railNames.join("|"),
          },
        ]
      : []),
  ]

  const fields = FIELDS.flatMap((field) => {
    const value = instructions[field]
    return typeof value === "string" ? [{ field, value }] : []
  })

  return (
    <Stack gap="m">
      <Flex justify="center" pb="s">
        <Image src={Bank3D} alt="" sx={{ size: "3xl" }} />
      </Flex>
      <Alert
        variant="info"
        description={[
          t(
            asset === "eurc"
              ? "bank.deposit.instructions.noticeEurc"
              : `bank.deposit.instructions.notice.${currency}`,
            { wallet: shortWallet },
          ),
          minimum
            ? t(
                asset === "eurc"
                  ? "bank.deposit.instructions.minimumEurc"
                  : "bank.deposit.instructions.minimum",
                { amount: minimum },
              )
            : null,
        ]
          .filter(Boolean)
          .join(" ")}
      />
      {/* Currency and rails are context, not values to copy: one split cell
          closing the card. */}
      <Stack
        sx={{
          mx: ["var(--modal-content-inset)", 0],
          borderRadius: [0, "l"],
          "& button": {
            display: "grid",
            placeItems: "center",
            minWidth: [44, 24],
            minHeight: [44, 24],
            flexShrink: 0,
          },
          "--bank-details-surface": getToken(
            "surfaces.containers.dim.dimOnHigh",
          ),
          bg: ["transparent", "var(--bank-details-surface)"],
          borderBlock: ["1px solid", "none"],
          borderColor: getToken("details.separators"),
        }}
      >
        {fields.map(({ field, value }, index) => {
          const label = t(`bank.deposit.instructions.field.${field}`)
          return (
            <Fragment key={field}>
              {index > 0 && <Separator />}
              <Flex
                align="center"
                gap="m"
                px={["var(--modal-content-padding)", "l"]}
                py={["l", "m"]}
              >
                <Stack gap="s" flex={1} minWidth={0}>
                  <Text fs="p5" color={getToken("text.medium")}>
                    {label}
                  </Text>
                  <Text fs="p4" fw={500} wordBreak="break-word">
                    {value}
                  </Text>
                </Stack>
                <CopyButton
                  text={value}
                  aria-label={t("bank.deposit.instructions.copy", { label })}
                />
              </Flex>
            </Fragment>
          )
        })}
        {fields.length > 0 && <Separator />}
        <Flex align="stretch">
          {details.map(({ key, label, value, data }, index) => (
            <Fragment key={key}>
              {index > 0 && <Separator orientation="vertical" />}
              <Stack
                gap="s"
                flex={1}
                minWidth={0}
                px={["var(--modal-content-padding)", "l"]}
                py={["l", "m"]}
              >
                <Text fs="p5" color={getToken("text.medium")}>
                  {label}
                </Text>
                <Text fs="p4" fw={500} wordBreak="break-word" data-rails={data}>
                  {value}
                </Text>
              </Stack>
            </Fragment>
          ))}
        </Flex>
      </Stack>
    </Stack>
  )
}
