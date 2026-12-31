import { ongoingReferendaTitlesQuery } from "@galacticcouncil/indexer/neckwork"
import { useQuery } from "@tanstack/react-query"
import Big from "big.js"
import { FC } from "react"

import { bestNumberQuery } from "@/api/chain"
import { ReferendaTrack } from "@/api/constants"
import { OngoingGovReferenda, TAccountVote } from "@/api/democracy"
import { neckworkClient } from "@/api/neckwork"
import { SReferenda, SReferendaBody } from "@/modules/staking/Referenda.styled"
import {
  getPerbillPercentage,
  getSupportThreshold,
  ginApprovalThreshold as getMinApprovalThreshold,
  useReferendaState,
} from "@/modules/staking/Referenda.utils"
import { ReferendaFooter } from "@/modules/staking/ReferendaFooter"
import { ReferendaHeader } from "@/modules/staking/ReferendaHeader"
import { ReferendaStatus } from "@/modules/staking/ReferendaStatus"
import { useAssets } from "@/providers/assetsProvider"
import { useRpcProvider } from "@/providers/rpcProvider"
import { toDecimal } from "@/utils/formatting"

type Props = {
  readonly id: number
  readonly item: OngoingGovReferenda
  readonly track: ReferendaTrack | undefined
  readonly totalIssuance: bigint | undefined
  readonly vote: TAccountVote | undefined
  readonly isGigaStaking?: boolean
}

export const Referenda: FC<Props> = ({
  id,
  item,
  track,
  totalIssuance,
  vote,
  isGigaStaking,
}) => {
  const rpc = useRpcProvider()
  const { native } = useAssets()

  const { data: title, isLoading } = useQuery({
    ...ongoingReferendaTitlesQuery(neckworkClient),
    select: (titles) => titles.get(id) ?? "",
  })

  const state = useReferendaState(item)

  const sum = item.tally.ayes + item.tally.nays

  const { data: bestNumberData } = useQuery(bestNumberQuery(rpc))
  const parachainBlockNumber = bestNumberData?.parachainBlockNumber

  const thresholdPercentage = getMinApprovalThreshold(
    track,
    item,
    parachainBlockNumber,
  )

  const ayesPercentage = Big(item.tally.ayes.toString())
    .div(sum.toString())
    .times(100)
    .toNumber()

  const naysPercentage = Big(item.tally.nays.toString())
    .div(sum.toString())
    .times(100)
    .toNumber()

  const {
    threshold,
    maxSupportBarValue,
    barPercentage,
    markPercentage,
    support,
  } = getSupportThreshold(
    track,
    item,
    totalIssuance ?? 0n,
    parachainBlockNumber,
  )

  const voted = !!vote

  if (!track) {
    return null
  }

  return (
    <SReferenda voted={voted}>
      <ReferendaHeader
        trackId={item.track}
        trackName={track.name}
        state={state}
        id={id}
        vote={vote}
        isGigaStaking={isGigaStaking}
      />
      <SReferendaBody>
        <ReferendaStatus
          ayeValue={toDecimal(item.tally.ayes, native.decimals)}
          ayePercent={ayesPercentage}
          thresholdPercent={thresholdPercentage}
          nayValue={toDecimal(item.tally.nays, native.decimals)}
          nayPercent={naysPercentage}
          supportPercent={barPercentage}
          supportThreshold={getPerbillPercentage(threshold)}
          supportMaxPercentage={getPerbillPercentage(maxSupportBarValue)}
          supportTooltipPercent={getPerbillPercentage(support)}
          supportMarkPercentage={markPercentage}
          voted={voted}
          title={title ?? ""}
          isTitledLoading={isLoading}
        />
      </SReferendaBody>
      <ReferendaFooter
        id={id}
        classId={item.track}
        voted={voted}
        isGigaStaking={isGigaStaking}
        title={title ?? ""}
      />
    </SReferenda>
  )
}
