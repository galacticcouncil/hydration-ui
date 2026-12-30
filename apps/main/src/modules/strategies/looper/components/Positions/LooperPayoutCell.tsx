import { Skeleton, Text } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { BreakdownValue } from "@/modules/strategies/looper/components/Shared/BreakdownValue"
import { LooperPayoutBreakdown } from "@/modules/strategies/looper/components/Shared/LooperPayoutBreakdown"
import {
  getPayouts,
  type LooperExitRow,
} from "@/modules/strategies/looper/utils/positions"

type LooperPayoutCellProps = {
  row: LooperExitRow
}

export const LooperPayoutCell: React.FC<LooperPayoutCellProps> = ({ row }) => {
  const { t } = useTranslation("common")
  const { isLoading, result } = row
  const payouts = getPayouts(row)

  if (isLoading) return <Skeleton width="4em" height="1em" />

  return (
    <Text
      as="div"
      fs="p4"
      fw={500}
      lh={1}
      width="fit-content"
      // the tooltip's clicks bubble through its portal to the clickable row
      onClick={(e) => e.stopPropagation()}
    >
      {result ? (
        <BreakdownValue
          breakdown={
            payouts.length > 0 && <LooperPayoutBreakdown payouts={payouts} />
          }
        >
          {t("currency", { value: result.paid.usd })}
        </BreakdownValue>
      ) : (
        t("notAvailable")
      )}
    </Text>
  )
}
