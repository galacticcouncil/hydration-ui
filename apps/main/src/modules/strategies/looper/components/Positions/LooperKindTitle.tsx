import { Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useTranslation } from "react-i18next"

import { type LoopKind } from "@/modules/strategies/looper/utils/loops"

type LooperKindTitleProps = {
  kind: LoopKind
}

export const LooperKindTitle: React.FC<LooperKindTitleProps> = ({ kind }) => {
  const { t } = useTranslation("looper")

  return (
    <Text
      as="span"
      font="primary"
      fs="p3"
      fw={500}
      lh={1}
      color={getToken("text.high")}
    >
      {t(`positions.${kind}`)}
    </Text>
  )
}
