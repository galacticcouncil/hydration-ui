import { getToken } from "@galacticcouncil/ui/utils"

export const signColor = (value: number) =>
  value < 0
    ? getToken("details.values.negative")
    : getToken("details.values.positive")
