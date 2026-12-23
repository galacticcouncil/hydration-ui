import {
  AnimatedValue,
  Flex,
  ProgressBar,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken, pxToRem } from "@galacticcouncil/ui/utils"
import { FC } from "react"
import { useTranslation } from "react-i18next"

const PROGRESS_MOVE_MS = 900

type LooperProgressProps = {
  readonly label: string
  readonly progress: number
  readonly leverage: number
}

export const LooperProgress: FC<LooperProgressProps> = ({
  label,
  progress,
  leverage,
}) => {
  const { t } = useTranslation(["strategies", "common"])

  return (
    <Flex direction="column" width={pxToRem(160)} maxWidth="100%">
      <Flex justify="space-between" align="baseline" gap="m">
        <Text
          fs="p6"
          fw={500}
          whiteSpace="nowrap"
          color={getToken("text.high")}
        >
          {label}{" "}
          <AnimatedValue
            value={progress}
            duration={PROGRESS_MOVE_MS}
            format={(value) =>
              t("common:percent", { value: Math.floor(value * 100) })
            }
          />
        </Text>
        <Text fs="p6" fw={500} whiteSpace="nowrap" color={getToken("text.low")}>
          <AnimatedValue
            value={leverage}
            duration={PROGRESS_MOVE_MS}
            format={(value) => t("cards.looper.leverage", { value })}
          />
        </Text>
      </Flex>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
      >
        <ProgressBar
          value={progress * 100}
          variant="gradient"
          animated
          size="medium"
          hideLabel
        />
      </div>
    </Flex>
  )
}
