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

type Props = {
  readonly label: string
  // 0..1
  readonly progress: number
}

// The looper's MultiplyProgress bar, without leverage: the status above it on
// the left, the percent on the right, counting to its new value.
export const DepositProgress: FC<Props> = ({ label, progress }) => {
  const { t } = useTranslation("common")

  return (
    <Flex direction="column" width={pxToRem(160)}>
      <Flex justify="space-between" align="baseline" gap="m">
        <Text
          fs="p6"
          fw={500}
          whiteSpace="nowrap"
          color={getToken("text.high")}
        >
          {label}
        </Text>
        <Text
          fs="p6"
          fw={500}
          whiteSpace="nowrap"
          color={getToken("text.high")}
        >
          <AnimatedValue
            value={progress}
            duration={PROGRESS_MOVE_MS}
            format={(value) => t("percent", { value: Math.floor(value * 100) })}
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
