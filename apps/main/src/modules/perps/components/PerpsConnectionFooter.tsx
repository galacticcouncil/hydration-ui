import { Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { FC } from "react"
import { Trans, useTranslation } from "react-i18next"

import { useConnectionState } from "@/modules/perps/PerpsPage.stream"

const stateColor = {
  connected: getToken("accents.success.emphasis"),
  reconnecting: getToken("accents.alertAlt.primary"),
  disconnected: getToken("accents.danger.secondary"),
} as const

export const PerpsConnectionFooter: FC = () => {
  const { t } = useTranslation("perps")
  const state = useConnectionState()

  return (
    <Text fs="p5" color={getToken("text.medium")} align="center" role="status">
      <Trans t={t} i18nKey={`connection.${state}`}>
        <span sx={{ color: stateColor[state] }} />
      </Trans>
    </Text>
  )
}
