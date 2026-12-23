import { useTranslation } from "react-i18next"

import { LooperDetailStat } from "@/modules/strategies/looper/components/Shared/LooperDetailStat"
import { type ClosedLooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { usePositionPnlHistory } from "@/modules/strategies/looper/hooks/usePositionPnlHistory"

type LooperPositionOriginProps = {
  position: Pick<ClosedLooperPosition, "id" | "address" | "pair">
  close?: { at: number | null; block: bigint | undefined; isLoading: boolean }
}

export const LooperPositionOrigin: React.FC<LooperPositionOriginProps> = ({
  position,
  close,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const history = usePositionPnlHistory(position, {
    until: close?.block,
    enabled: !close || close.block !== undefined,
  })

  return (
    <>
      <LooperDetailStat
        label={t("looper.positionPage.opened")}
        value={
          history.data
            ? t("common:date.daytime", {
                value: new Date(history.data.creationTimestamp * 1000),
              })
            : t("common:notAvailable")
        }
        isLoading={history.isLoading || close?.isLoading}
      />
      {close && (
        <LooperDetailStat
          label={t("looper.positions.closed")}
          value={
            close.at === null
              ? t("common:notAvailable")
              : t("common:date.daytime", { value: new Date(close.at) })
          }
          isLoading={close.isLoading}
        />
      )}
    </>
  )
}
