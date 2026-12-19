export const LOOP_KINDS = ["yield", "directional"] as const

export const isFromControl = (e: React.MouseEvent) =>
  !!(e.target as HTMLElement).closest("button, a, [role='menuitem']")
