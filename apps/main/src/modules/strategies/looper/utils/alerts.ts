import { type AlertProps } from "@galacticcouncil/ui/components"

export type FormAlert = Pick<AlertProps, "variant" | "title" | "action"> & {
  blocks: boolean
  description: string
}

export const pickAlerts = (
  alerts: readonly (FormAlert | false | null | undefined)[],
): FormAlert[] => {
  const list = alerts.filter((a): a is FormAlert => !!a)
  const blocker = list.find((a) => a.blocks)
  return blocker ? [blocker] : list
}
