import { MoveUpRight } from "@galacticcouncil/ui/assets/icons"
import {
  ExternalLink,
  Flex,
  Icon,
  Stack,
  Text,
  Tooltip,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useTranslation } from "react-i18next"

import { AssetLogo } from "@/components/AssetLogo"
import {
  type ActivityPosition,
  useActivityDescription,
} from "@/modules/strategies/looper/hooks/useActivityDescription"
import { type PositionActivityRow } from "@/modules/strategies/looper/hooks/usePositionPnlHistory"

export type LooperActivityDescriptionProps = {
  activity: PositionActivityRow
  row: ActivityPosition
}

export const LooperActivityDescription: React.FC<
  LooperActivityDescriptionProps
> = ({ activity, row }) => {
  const { t } = useTranslation("common")
  const { amount, usd, logoId, detail, link } = useActivityDescription(
    activity,
    row,
  )

  return (
    <Flex align="center" justify={["end", "space-between"]} gap="m">
      <Stack gap="xs">
        {amount !== null && (
          <Flex align="center" justify={["end", "start"]} gap="s" wrap>
            <AssetLogo id={logoId} size="extra-small" />
            <Text fs="p4" fw={500} color={getToken("text.high")}>
              {amount}
            </Text>
            {usd !== null && (
              <Text fs="p4" color={getToken("text.medium")}>
                {t("parenthesized", { value: usd })}
              </Text>
            )}
          </Flex>
        )}
        {detail && (
          <Text fs="p5" color={getToken("text.medium")}>
            {detail}
          </Text>
        )}
      </Stack>
      <Tooltip text={t("openInExplorer")} size="small" asChild>
        <ExternalLink
          href={link}
          underlined={false}
          aria-label={t("openInExplorer")}
        >
          <Icon
            component={MoveUpRight}
            size="s"
            color={getToken("text.medium")}
          />
        </ExternalLink>
      </Tooltip>
    </Flex>
  )
}
