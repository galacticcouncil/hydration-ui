import { useCopy } from "@galacticcouncil/utils"
import { ThemeUICSSProperties } from "@theme-ui/css"

import { CheckIcon, CopyIcon } from "@/assets/icons"
import { Icon } from "@/components/Icon"

type RenderProps = {
  copied: boolean
}

export type CopyButtonProps = {
  text: string
  delay?: number
  defaultIcon?: React.ComponentType
  copiedIcon?: React.ComponentType
  iconSize?: ThemeUICSSProperties["size"]
  children?: (props: RenderProps) => React.ReactNode
} & Omit<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  "onClick" | "disabled" | "type" | "children"
>

export const CopyButton: React.FC<CopyButtonProps> = ({
  text,
  delay = 5000,
  defaultIcon = CopyIcon,
  copiedIcon = CheckIcon,
  iconSize = "s",
  children,
  ...props
}) => {
  const { copied, copy } = useCopy(delay)
  return (
    <button
      type="button"
      disabled={copied}
      data-copied={copied}
      aria-label="Copy to clipboard"
      title="Copy to clipboard"
      {...props}
      onClick={(e) => {
        e.stopPropagation()
        copy(text)
      }}
    >
      {children ? (
        children({ copied })
      ) : (
        <Icon size={iconSize} component={copied ? copiedIcon : defaultIcon} />
      )}
    </button>
  )
}
