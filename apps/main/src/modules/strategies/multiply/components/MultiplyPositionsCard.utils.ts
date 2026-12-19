export const LOOP_KINDS = ["yield", "directional"] as const

// a click on a button or link inside a clickable area is that control's own
export const isFromControl = (e: React.MouseEvent) =>
  !!(e.target as HTMLElement).closest("button, a, [role='menuitem']")
