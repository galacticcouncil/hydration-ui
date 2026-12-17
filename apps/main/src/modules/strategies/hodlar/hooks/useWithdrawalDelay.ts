import { useTranslation } from "react-i18next"

export const useWithdrawalDelay = (seconds: bigint) => {
  const { t } = useTranslation("common")
  if (seconds > 0n && seconds % 3600n === 0n)
    return t("hour", { count: Number(seconds / 3600n) })
  if (seconds % 60n === 0n) return t("minute", { count: Number(seconds / 60n) })
  return t("second", { count: Number(seconds) })
}
