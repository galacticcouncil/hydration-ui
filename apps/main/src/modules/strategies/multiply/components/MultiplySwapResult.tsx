import { Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useTranslation } from "react-i18next"

type MultiplySwapResultProps = {
  // against the oracle; positive is a gain
  value: number
  base: number
  symbol: string
}

export const MultiplySwapResult: React.FC<MultiplySwapResultProps> = ({
  value,
  base,
  symbol,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const prefix = value > 0 ? "+" : ""

  return (
    <Text fs="p5" fw={500}>
      {t("common:currency", { prefix, value, symbol })}{" "}
      <Text
        as="span"
        color={
          value > 0
            ? getToken("accents.success.emphasis")
            : value < 0
              ? getToken("accents.danger.emphasis")
              : undefined
        }
      >
        {t("common:parenthesized", {
          value: t("common:percent", {
            prefix,
            value: base > 0 ? (value / base) * 100 : 0,
          }),
        })}
      </Text>
    </Text>
  )
}
