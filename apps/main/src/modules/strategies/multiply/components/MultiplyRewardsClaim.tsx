import {
  Flex,
  LoadingButton,
  Paper,
  Stack,
  Text,
  Tooltip,
  ValueStats,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useTranslation } from "react-i18next"

import { AuthorizedAction } from "@/components/AuthorizedAction/AuthorizedAction"
import {
  NothingClaimableError,
  useClaimMultiplyRewards,
  useMultiplyRewards,
} from "@/modules/strategies/multiply/hooks/useMultiplyRewards"
import {
  mergeRewards,
  sumRewardsUsd,
} from "@/modules/strategies/multiply/utils/rewards"

type Props = {
  variant?: "inline" | "section" | "stat"
}

// The rewards of open and closed positions alike, claimed together.
export const MultiplyRewardsClaim: React.FC<Props> = ({
  variant = "inline",
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const { positions } = useMultiplyRewards()
  const claim = useClaimMultiplyRewards()

  if (!positions.length) return null

  const rewards = mergeRewards(positions.flatMap((p) => p.rewards))
  const isSection = variant === "section"
  const isStat = variant === "stat"
  const total = t("common:currency", { value: sumRewardsUsd(rewards) })

  const content = (
    <Stack gap="s">
      <Flex
        align="center"
        justify={isSection || isStat ? "space-between" : "flex-end"}
        gap="m"
      >
        {isStat ? (
          <ValueStats
            wrap
            size="small"
            label={t("multiply.rewards.title")}
            value={total}
          />
        ) : (
          <Stack gap="s" align={isSection ? "flex-start" : "flex-end"}>
            <Text fs="p6" lh={1} color={getToken("text.medium")}>
              {t("multiply.rewards.title")}
            </Text>
            <Text fs="p4" lh={1} fw={500}>
              {total}
            </Text>
          </Stack>
        )}
        <AuthorizedAction size="small">
          {/* small: the other sizes open a drawer on a mobile tap */}
          <Tooltip
            asChild
            size="small"
            delayDuration={0}
            side="bottom"
            text={
              <Stack gap="s">
                {rewards.map((reward) => (
                  <Flex
                    key={reward.rewardTokenAddress}
                    justify="space-between"
                    gap="l"
                  >
                    <Text fs="p6" fw={500}>
                      {t("common:currency", {
                        value: reward.amount,
                        symbol: reward.rewardTokenSymbol,
                      })}
                    </Text>
                    <Text fs="p6" color={getToken("text.medium")}>
                      {t("common:currency", { value: reward.amountUsd })}
                    </Text>
                  </Flex>
                ))}
              </Stack>
            }
          >
            <LoadingButton
              size="small"
              isLoading={claim.isPending}
              disabled={claim.isPending}
              onClick={() => claim.mutate(positions)}
            >
              {t("common:claim")}
            </LoadingButton>
          </Tooltip>
        </AuthorizedAction>
      </Flex>
      {claim.error instanceof NothingClaimableError && (
        <Text
          role="alert"
          fs="p6"
          align={isSection || isStat ? "left" : "right"}
          color={getToken("accents.alertAlt.primary")}
        >
          {t("multiply.rewards.notClaimable")}
        </Text>
      )}
    </Stack>
  )

  if (isSection) return <Paper p="l">{content}</Paper>
  // its own grid cell, so the summary has no empty one without rewards
  if (isStat) return <div>{content}</div>
  return content
}
