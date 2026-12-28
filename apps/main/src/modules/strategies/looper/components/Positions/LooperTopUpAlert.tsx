import {
  Alert,
  type AlertProps,
  Flex,
  Stack,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { type Hex } from "viem"

import { AddressTag } from "@/components/AddressTag"
import { AssetLogo } from "@/components/AssetLogo"
import { type useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"

type LooperTopUpAlertProps = {
  variant?: AlertProps["variant"]
  title: string
  asset: ReturnType<ReturnType<typeof useResolveAssetDisplay>>
  steps: string
  // left out once nothing more has to be sent
  address?: Hex
  // shown under the address, falsy ones left out
  notes: ReactNode[]
}

export const LooperTopUpAlert: React.FC<LooperTopUpAlertProps> = ({
  variant = "warning",
  title,
  asset,
  steps,
  address,
  notes,
}) => {
  const { t } = useTranslation("strategies")

  return (
    <Alert
      variant={variant}
      title={title}
      description={
        <Stack gap="base">
          <Flex align="center" gap="s">
            <AssetLogo id={asset.logoId} size="small" />
            <Text fs="p4" fw={500} lh={1.3} color={getToken("text.high")}>
              {asset.name}
            </Text>
          </Flex>
          <Text fs="p4" fw={500} lh={1.3} color={getToken("text.high")}>
            {steps}
          </Text>
          {address && (
            <AddressTag
              label={t("looper.stalledDebt.address")}
              address={address}
              fs="p4"
            />
          )}
          {notes.filter(Boolean).map((note, i) => (
            <Text
              key={i}
              fs="p4"
              fw={500}
              lh={1.3}
              color={getToken("text.high")}
            >
              {note}
            </Text>
          ))}
        </Stack>
      }
    />
  )
}
