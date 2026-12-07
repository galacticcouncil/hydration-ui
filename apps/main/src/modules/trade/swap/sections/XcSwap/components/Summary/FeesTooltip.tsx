import { Grid, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { Fragment } from "react"
import { useTranslation } from "react-i18next"

type FeeRow = {
  readonly label: string
  readonly amount: string
  readonly usd: string
}

type FeesTooltipProps = {
  readonly rows: ReadonlyArray<FeeRow>
}

export const FeesTooltip = ({ rows }: FeesTooltipProps) => {
  const { t } = useTranslation("common")

  return (
    <Grid columnTemplate="auto auto" columnGap="l" rowGap="s">
      {rows.map(({ label, amount, usd }) => (
        <Fragment key={label}>
          <Text>{label}</Text>
          <Text align="right">
            {amount}{" "}
            <Text as="span" color={getToken("text.medium")}>
              {t("parenthesized", { value: usd })}
            </Text>
          </Text>
        </Fragment>
      ))}
    </Grid>
  )
}
