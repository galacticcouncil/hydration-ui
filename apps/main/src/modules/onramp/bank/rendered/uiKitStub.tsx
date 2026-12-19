/**
 * Test-only stand-in for `@galacticcouncil/ui/components`, used by the rendered
 * bank tests through `vi.mock(..., () => import("./uiKitStub"))`. The real kit
 * does not load under vitest: its sources import SVGs as `?react` (svgr) and use
 * a package-local `@/` alias, and its styles use Emotion component selectors
 * that need the Emotion babel transform; all three come only from the app's
 * Vite config. Each stub keeps the props the bank screens rely on (disabled,
 * type, value, label, text) as plain DOM, so tests read what a user acts on.
 */
import {
  Children,
  cloneElement,
  createContext,
  FC,
  isValidElement,
  ReactElement,
  ReactNode,
  useContext,
} from "react"

type ChildrenProps = { children?: ReactNode }

/** The `data-*` props a screen sets for tests, passed to the DOM as given. */
const dataProps = (props: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(props).filter(([k]) => k.startsWith("data-")),
  )

export const ModalBody: FC<ChildrenProps> = ({ children }) => (
  <div>{children}</div>
)
export const Stack: FC<
  ChildrenProps & { role?: string; "aria-label"?: string }
> = ({ children, role, "aria-label": label, ...rest }) => (
  <div aria-label={label} role={role} {...dataProps(rest)}>
    {children}
  </div>
)
export const Flex: FC<ChildrenProps> = ({ children, ...rest }) => (
  <div {...dataProps(rest)}>{children}</div>
)
export const FormField: FC<ChildrenProps & { error?: string }> = ({
  children,
  error,
}) => (
  <div>
    {children}
    {error && <span data-field-error="1">{error}</span>}
  </div>
)
export const Text: FC<ChildrenProps> = ({ children, ...rest }) => (
  <span {...dataProps(rest)}>{children}</span>
)
export const Separator: FC = () => <hr />
export const Skeleton: FC = () => <i>skeleton</i>
export const Icon: FC = () => null
export const AssetLogo: FC = () => null

type ButtonProps = ChildrenProps & {
  onClick?: () => void
  disabled?: boolean
  type?: "submit" | "button"
  variant?: string
}

export const Button: FC<ButtonProps> = ({
  children,
  onClick,
  disabled,
  type,
  variant,
  ...rest
}) =>
  type === "submit" ? (
    <button
      type="submit"
      data-variant={variant ?? "primary"}
      onClick={onClick}
      disabled={disabled}
      {...dataProps(rest)}
    >
      {children}
    </button>
  ) : (
    <button
      type="button"
      data-variant={variant ?? "primary"}
      onClick={onClick}
      disabled={disabled}
      {...dataProps(rest)}
    >
      {children}
    </button>
  )
export const LoadingButton = Button
export const TextButton = Button

export const Alert: FC<{ description: string }> = ({ description }) => (
  <p data-alert="1">{description}</p>
)

export const OptionCard: FC<{
  label: string
  description?: string
  value?: ReactNode
  isActive?: boolean
  onClick: () => void
  disabled?: boolean
}> = ({ label, description, value, isActive, onClick, disabled }) => (
  <>
    <button
      type="button"
      data-option={label}
      data-active={isActive ? "1" : "0"}
      onClick={onClick}
      disabled={disabled}
    >
      {label}
    </button>
    {description && <span>{description}</span>}
    {value}
  </>
)

export const Chip: FC<ChildrenProps & { "data-tone"?: string }> = ({
  children,
  "data-tone": tone,
  ...rest
}) => (
  <span data-chip={tone ?? "1"} {...dataProps(rest)}>
    {children}
  </span>
)
export const Paper: FC<ChildrenProps> = ({ children, ...rest }) => (
  <section {...dataProps(rest)}>{children}</section>
)
export const Grid: FC<ChildrenProps> = ({ children }) => <div>{children}</div>

export const CopyButton: FC<{ text: string }> = ({ text }) => (
  <button type="button" data-copy={text}>
    copy
  </button>
)

export const Input: FC<Record<string, unknown>> = (props) => (
  <input {...props} />
)

type PickProps = { onPick?: (value: string) => void }

export const ToggleGroup: FC<
  ChildrenProps & { value: string; onValueChange: (value: string) => void }
> = ({ children, value, onValueChange }) => (
  <div data-toggle={value}>
    {Children.map(children, (child) =>
      isValidElement(child)
        ? cloneElement(child as ReactElement<PickProps>, {
            onPick: onValueChange,
          })
        : child,
    )}
  </div>
)

export const ToggleGroupItem: FC<
  ChildrenProps & PickProps & { value: string; disabled?: boolean }
> = ({ children, value, onPick, disabled }) => (
  <button
    type="button"
    data-toggle-item={value}
    disabled={disabled}
    onClick={() => onPick?.(value)}
  >
    {children}
  </button>
)

// ---- stage 3: the transaction review modal and summaries ----------------

export const Modal: FC<
  ChildrenProps & {
    open?: boolean
    onOpenChange?: (open: boolean) => void
    topContent?: ReactNode
  }
> = ({ children, open, onOpenChange, topContent }) =>
  open ? (
    <div data-modal="1">
      {topContent}
      <button
        type="button"
        data-modal-close="1"
        onClick={() => onOpenChange?.(false)}
      >
        modal-close
      </button>
      {children}
    </div>
  ) : null
export const ModalHeader: FC<{
  title?: string
  description?: string
  onBack?: () => void
  onClose?: () => void
}> = ({ title, description, onBack, onClose }) => (
  <header>
    {onBack && (
      <button type="button" data-header-back="1" onClick={onBack}>
        header-back
      </button>
    )}
    <h2>{title}</h2>
    {description && <p data-header-description="1">{description}</p>}
    {onClose && (
      <button type="button" data-header-close="1" onClick={onClose}>
        header-close
      </button>
    )}
  </header>
)
export const ModalFooter: FC<ChildrenProps> = ({ children }) => (
  <div>{children}</div>
)
export const ModalContentDivider: FC = () => <hr />
export const Stepper: FC<{ steps: string[]; activeStepIndex: number }> = ({
  steps,
  activeStepIndex,
}) => <ol data-step={steps[activeStepIndex]} data-steps={steps.join("|")} />
export const SummaryRow: FC<{ label: ReactNode; content: ReactNode }> = ({
  label,
  content,
}) => (
  <div data-summary="1">
    {label}: {content}
  </div>
)
export const SummaryRowLabel = Text
export const SummaryRowValue = Text
export const Toggle: FC = () => null
export const Spinner: FC = () => null
export const Image: FC = () => null
export const DEFAULT_AUTO_CLOSE_TIME = 5000
export const Notification: FC = () => null

type SelectStubProps = {
  "data-field"?: string
  items: ReadonlyArray<{ key: string; label: string }>
  value?: string
  placeholder?: string
  onValueChange: (value: string) => void
}

/** The kit's Select as a native select: the option values are the item keys. */
export const Select: FC<SelectStubProps> = ({
  "data-field": name,
  items,
  value,
  placeholder,
  onValueChange,
}) => (
  <select
    name={name}
    value={value ?? ""}
    onChange={(e) => onValueChange(e.target.value)}
  >
    <option value="">{placeholder}</option>
    {items.map((item) => (
      <option key={item.key} value={item.key}>
        {item.label}
      </option>
    ))}
  </select>
)

// ---- stage 4: a row's overflow menu (always open in the stub) ------------

export const DropdownMenu: FC<ChildrenProps> = ({ children }) => (
  <div data-menu="1">{children}</div>
)
export const DropdownMenuTrigger: FC<ChildrenProps> = () => null
export const DropdownMenuContent: FC<ChildrenProps> = ({ children }) => (
  <div>{children}</div>
)
export const DropdownMenuItem: FC<
  ChildrenProps & { onSelect?: () => void; disabled?: boolean }
> = ({ children, onSelect, disabled }) => (
  <button type="button" disabled={disabled} onClick={() => onSelect?.()}>
    {children}
  </button>
)
export const MenuItem: FC<ChildrenProps> = ({ children }) => <>{children}</>
export const MenuItemIcon: FC = () => null
export const MenuItemLabel: FC<ChildrenProps> = ({ children }) => (
  <>{children}</>
)
// ---- a controlled dialog (ModalRoot + ModalContent), drawn in place --------
// Radix reports its X, Escape and an outside click as onOpenChange(false); the
// stub draws one control per path, so each is a separate user action.

const DialogContext = createContext<{
  open: boolean
  onOpenChange?: (open: boolean) => void
}>({ open: false })
export const ModalRoot: FC<
  ChildrenProps & { open?: boolean; onOpenChange?: (open: boolean) => void }
> = ({ children, open = false, onOpenChange }) => (
  <DialogContext.Provider value={{ open, onOpenChange }}>
    {children}
  </DialogContext.Provider>
)
export const ModalContent: FC<ChildrenProps> = ({ children }) => {
  const { open, onOpenChange } = useContext(DialogContext)
  if (!open) return null
  return (
    <div
      data-dialog="1"
      role="dialog"
      onKeyDown={(e) => {
        if (e.key === "Escape") onOpenChange?.(false)
      }}
    >
      <div data-dialog-outside="1" onClick={() => onOpenChange?.(false)} />
      <button
        type="button"
        data-dialog-close="1"
        onClick={() => onOpenChange?.(false)}
      >
        dialog-close
      </button>
      {children}
    </div>
  )
}

export const Box: FC<ChildrenProps> = ({ children }) => <div>{children}</div>
export const ModalContainer: FC<ChildrenProps> = ({ children }) => (
  <div>{children}</div>
)
