import { differenceInSeconds } from "date-fns"
import { millisecondsInMinute, millisecondsInSecond } from "date-fns/constants"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { useHarmonicIntervalFn } from "react-use"

type UseRelativeDateOptions = {
  shortFormat?: boolean
  /** show seconds under 5 minutes old ("4m 12s ago") */
  withSeconds?: boolean
}

export function useRelativeDate(
  date: Date,
  { shortFormat = false, withSeconds = false }: UseRelativeDateOptions = {},
) {
  const { t } = useTranslation("common")
  const [, setTick] = useState(0)

  useHarmonicIntervalFn(
    () => {
      setTick((tick) => tick + 1)
    },
    getUpdateInterval(date, withSeconds),
  )

  return t(shortFormat ? "date.relative.short" : "date.relative", {
    value: date,
    seconds: withSeconds,
  })
}

function getUpdateInterval(date: Date, withSeconds: boolean) {
  const secondsDiff = differenceInSeconds(new Date(), date)
  return secondsDiff < (withSeconds ? 5 * 60 : 60)
    ? millisecondsInSecond
    : millisecondsInMinute
}
