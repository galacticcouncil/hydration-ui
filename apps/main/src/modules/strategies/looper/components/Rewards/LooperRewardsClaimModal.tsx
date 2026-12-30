import { LooperRewardsModal } from "@/modules/strategies/looper/components/Rewards/LooperRewardsModal"
import {
  NothingClaimableError,
  type useLooperRewardsClaim,
} from "@/modules/strategies/looper/hooks/useLooperRewards"

type LooperRewardsClaimModalProps = {
  rewards: ReturnType<typeof useLooperRewardsClaim>
  open: boolean
  onOpenChange: (open: boolean) => void
}

export const LooperRewardsClaimModal: React.FC<
  LooperRewardsClaimModalProps
> = ({ rewards, open, onOpenChange }) => (
  <LooperRewardsModal
    open={open}
    onOpenChange={onOpenChange}
    claimable={rewards.rows}
    claimableUsd={rewards.claimableUsd}
    isClaiming={rewards.isClaiming}
    onClaim={() =>
      rewards.claim({
        onSuccess: () => onOpenChange(false),
        onError: (error) => {
          if (error instanceof NothingClaimableError) onOpenChange(false)
        },
      })
    }
    positions={rewards.earning}
    prime={rewards.prime}
    priceUsd={rewards.primePriceUsd}
    hasBlockedPrime={rewards.hasBlockedPrime}
  />
)
