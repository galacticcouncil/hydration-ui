import { SOptionRow } from "@/modules/strategies/looper/components/LoopPicker/LooperOptionRow.styled"

type LooperOptionRowProps = {
  selected: boolean
  disabled?: boolean
  onSelect: () => void
  children: React.ReactNode
}

export const LooperOptionRow: React.FC<LooperOptionRowProps> = ({
  selected,
  disabled = false,
  onSelect,
  children,
}) => (
  <SOptionRow
    selected={selected}
    isClickable={!disabled}
    tabIndex={disabled ? -1 : 0}
    aria-selected={selected}
    aria-disabled={disabled}
    onClick={disabled ? undefined : onSelect}
    onKeyDown={(e) => {
      if (disabled || (e.key !== "Enter" && e.key !== " ")) return
      e.preventDefault()
      onSelect()
    }}
  >
    {children}
  </SOptionRow>
)
