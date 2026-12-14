import {
  Flex,
  LoadingButton,
  Stack,
  Text,
  Tooltip,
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

// The rewards of open and closed positions alike, claimed together.
export const MultiplyRewardsClaim: React.FC = () => {
  const { t } = useTranslation(["strategies", "common"])
  const { positions } = useMultiplyRewards()
  const claim = useClaimMultiplyRewards()

  if (!positions.length) return null

  const rewards = mergeRewards(positions.flatMap((p) => p.rewards))

  return (
    <Stack gap="s">
      <Flex align="center" justify="flex-end" gap="m">
        <Stack gap="s" align="flex-end">
          <Text fs="p6" lh={1} color={getToken("text.medium")}>
            {t("multiply.rewards.title")}
          </Text>
          <Text fs="p4" lh={1} fw={500}>
            {t("common:currency", { value: sumRewardsUsd(rewards) })}
          </Text>
        </Stack>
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
          align="right"
          color={getToken("accents.alertAlt.primary")}
        >
          {t("multiply.rewards.notClaimable")}
        </Text>
      )}
    </Stack>
  )
}
