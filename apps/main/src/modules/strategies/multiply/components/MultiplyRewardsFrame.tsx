import { Paper } from "@galacticcouncil/ui/components"

export type MultiplyRewardsVariant = "inline" | "section" | "stat"

type MultiplyRewardsFrameProps = {
  variant: MultiplyRewardsVariant
  children: React.ReactNode
}

export const MultiplyRewardsFrame: React.FC<MultiplyRewardsFrameProps> = ({
  variant,
  children,
}) => {
  if (variant === "section") return <Paper p="l">{children}</Paper>
  // its own grid cell, so the summary has no empty one without rewards
  if (variant === "stat") return <div>{children}</div>
  return children
}
