import { type AlertProps } from "@galacticcouncil/ui/components"

export type FormAlert = Pick<AlertProps, "variant" | "action"> & {
  /** blocks submit (an unaccepted acknowledgement counts) */
  blocks: boolean
  description: string
}

/**
 * The alerts a form shows: the first blocker only, or every alert when none
 * blocks. `alerts` is in priority order, most serious first.
 */
export const pickAlerts = (
  alerts: readonly (FormAlert | false | null | undefined)[],
): FormAlert[] => {
  const list = alerts.filter((a): a is FormAlert => !!a)
  const blocker = list.find((a) => a.blocks)
  return blocker ? [blocker] : list
}
