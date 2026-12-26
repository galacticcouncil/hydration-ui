import Bank3D from "@galacticcouncil/ui/assets/images/Bank3D.webp"
import {
  Alert,
  Box,
  Chip,
  Flex,
  Image,
  LoadingButton,
  Paper,
  Skeleton,
  Stack,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { bankToneVariant } from "@/modules/onramp/bank/components/BankStatusPill"
import type { BankTile } from "@/modules/onramp/bank/utils/bankTile"

type BankSetupTileProps = {
  tile: BankTile
  onAction?: () => void
  busy?: boolean
  error?: string
}

/**
 * One saved-status tile (Figma M01-M08; "Ramp / Unfinished bank setup",
 * Wallet Redesign 11377:79757): bank art, title and line, status chip and
 * one primary action.
 */
export const BankSetupTile: FC<BankSetupTileProps> = ({
  tile,
  onAction,
  busy,
  error,
}) => {
  const { t } = useTranslation(["onramp"])
  if (tile.kind === "loading")
    return (
      <Paper p="xl">
        <Skeleton height={120} />
      </Paper>
    )

  const account = tile.account
  const currencyCode = account?.currency ?? tile.currency
  const currency = currencyCode
    ? t(`bank.deposit.currency.${currencyCode}`)
    : ""
  const key = account
    ? `bank.tile.account.${account.status}`
    : `bank.tile.${tile.kind}`
  // Figma "Ramp / Unfinished bank setup": the currency leads the line,
  // "USD · …" for an account and "USD bank deposits · …" for a setup step.
  const context = account
    ? currency
    : currency && t("bank.tile.context.deposits", { currency })
  const description = t(`${key}.description` as "bank.tile.setUp.description", {
    currency,
  })

  return (
    <Stack
      as={Paper}
      px={["l", "xl"]}
      py={["l", "xl"]}
      gap="m"
      data-bank-tile={tile.kind}
    >
      <Flex
        align={["stretch", null, "center"]}
        direction={["column", null, "row"]}
        gap={["m", null, "xl"]}
      >
        <Flex align="center" gap={["m", null, "xl"]} flex={1} minWidth={0}>
          <Image
            src={Bank3D}
            alt=""
            sx={{ size: ["2.5rem", "3.5rem"], flexShrink: 0 }}
          />
          <Stack minWidth={0}>
            <Text
              font="primary"
              fs="p2"
              lh="xl"
              fw={500}
              color={getToken("text.high")}
            >
              {t(`${key}.title` as "bank.tile.setUp.title", { currency })}
            </Text>
            <Text fs="p3" lh="l" color={getToken("text.medium")}>
              {context ? `${context} · ${description}` : description}
            </Text>
          </Stack>
        </Flex>
        <Flex align="center" justify="space-between" gap={["m", null, "xl"]}>
          <Chip
            variant={bankToneVariant(tile.tone)}
            size="medium"
            rounded
            data-tone={tile.tone}
            sx={{ textTransform: "uppercase" }}
          >
            {t(`${key}.pill` as "bank.tile.setUp.pill")}
          </Chip>
          {onAction && (
            // A fixed action column (158px in Figma) keeps the chips of
            // stacked tiles in line; the button hugs its label inside it.
            <Box width={["auto", null, "9.875rem"]} flexShrink={0}>
              <LoadingButton
                size="medium"
                variant="primary"
                isLoading={!!busy}
                disabled={!!busy}
                onClick={onAction}
                sx={{ minWidth: "7.5rem" }}
              >
                {t(`${key}.cta` as "bank.tile.setUp.cta")}
              </LoadingButton>
            </Box>
          )}
        </Flex>
      </Flex>
      {error && <Alert variant="warning" description={error} />}
    </Stack>
  )
}
