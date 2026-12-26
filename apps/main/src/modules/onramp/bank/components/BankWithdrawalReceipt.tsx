import { LandmarkIcon } from "@galacticcouncil/ui/assets/icons"
import {
  AssetLogo,
  Box,
  Flex,
  Icon,
  ModalBody,
  Separator,
  Stack,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import type { ReactNode } from "react"

/**
 * The shared metadata icon (asset 22) paints a white square under its blue
 * circle, which shows as a light ring on dark surfaces. The bank screens use
 * this copy without that square, like bank-hollar.svg.
 */
export const USDC_ICON = "/images/bank-usdc.svg"

type BankWithdrawalSummaryProps = {
  label: string
  amount: ReactNode
  source?: string
  account?: string | null
  arrival?: { label: string; estimate: string; note: string }
  amountIcon?: ReactNode
}

type BankWithdrawalReceiptProps = BankWithdrawalSummaryProps & {
  notice?: ReactNode
  children: ReactNode
  statusId?: string
}

export function BankWithdrawalSummary({
  label,
  amount,
  source,
  account,
  arrival,
  amountIcon,
}: BankWithdrawalSummaryProps) {
  return (
    <Stack
      align="center"
      gap="base"
      p="l"
      sx={{
        borderRadius: "xl",
        bg: getToken("surfaces.containers.dim.dimOnHigh"),
        textAlign: "center",
      }}
    >
      <Text fs="p6" color={getToken("text.low")}>
        {label}
      </Text>
      <Flex align="center" gap="base">
        {/* Every payout here is in USDC, so the amount carries its logo;
            the bank sits by the account line below. */}
        {amountIcon ?? <AssetLogo src={USDC_ICON} alt="" size="small" />}
        <Text font="primary" fs="h6" fw={500} sx={{ overflowWrap: "anywhere" }}>
          {amount}
        </Text>
      </Flex>
      {source && (
        <Text fs="p6" color={getToken("text.medium")}>
          {source}
        </Text>
      )}
      {account && (
        <Flex align="center" justify="center" gap="xs">
          <Icon
            component={LandmarkIcon}
            size="xs"
            color={getToken("text.low")}
            aria-hidden
          />
          <Text fs="p6" color={getToken("text.low")}>
            {account}
          </Text>
        </Flex>
      )}
      {arrival && (
        <>
          <Separator sx={{ alignSelf: "stretch", mx: "-l" }} />
          <Flex align="center" justify="center" wrap gap="s">
            <Text fs="p5" color={getToken("text.medium")}>
              {arrival.label}
            </Text>
            <Text fs="p5" fw={500}>
              {arrival.estimate}
            </Text>
            <Separator
              orientation="vertical"
              height={12}
              sx={{ display: ["none", "block"] }}
            />
            <Text fs="p5" color={getToken("text.medium")}>
              {arrival.note}
            </Text>
          </Flex>
        </>
      )}
    </Stack>
  )
}

export function BankWithdrawalReceipt({
  label,
  amount,
  source,
  account,
  notice,
  children,
  statusId,
}: BankWithdrawalReceiptProps) {
  return (
    <ModalBody
      noPadding
      maxHeight={[
        "none",
        "max(8rem, calc(80dvh - var(--modal-top-content-height) - 15rem))",
      ]}
    >
      <div data-cash-out-status={statusId}>
        <Box p="var(--modal-content-padding)">
          <BankWithdrawalSummary {...{ label, amount, source, account }} />
        </Box>
        {notice && (
          <>
            <Separator />
            <Stack gap="base" p="var(--modal-content-padding)">
              {notice}
            </Stack>
          </>
        )}
        <Separator />
        <Stack gap="l" px="var(--modal-content-padding)" py="l">
          {children}
        </Stack>
      </div>
    </ModalBody>
  )
}
