import {
  AssetLabel,
  Stack,
  TableCell,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useTranslation } from "react-i18next"

import { AssetLabelFullContainer } from "@/components/AssetLabelFull"
import { AssetLogo } from "@/components/AssetLogo"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { apyColor } from "@/modules/strategies/looper/utils/apy"

export const useOptionCells = () => {
  const { t } = useTranslation(["strategies", "common"])
  const display = useResolveAssetDisplay()

  return {
    asset: (id: string, reason: string | null) => (
      <TableCell>
        <AssetLabelFullContainer>
          <AssetLogo id={display(id).logoId} size="small" />
          <Stack gap="xs">
            <AssetLabel symbol={display(id).symbol} />
            {reason && (
              <Text fs="p6" color={getToken("text.low")}>
                {reason}
              </Text>
            )}
          </Stack>
        </AssetLabelFullContainer>
      </TableCell>
    ),
    /** `leverage` is the shown leverage the APY applies to. */
    apy: (value: number | null, leverage?: number) => (
      <TableCell sx={{ textAlign: "end" }}>
        <Text fs="p4" fw={600} color={apyColor(value)}>
          {value === null
            ? t("common:notAvailable")
            : t("common:percent", { value: value * 100 })}
        </Text>
        {value !== null && leverage !== undefined && (
          <Text fs="p6" color={getToken("text.low")}>
            {t("cards.looper.atLeverage", { value: leverage })}
          </Text>
        )}
      </TableCell>
    ),
    leverage: (value: number) => (
      <TableCell sx={{ textAlign: "end" }}>
        <Text fs="p4" fw={600}>
          {t("cards.looper.leverage", { value })}
        </Text>
      </TableCell>
    ),
  }
}
