import { Paper } from "@galacticcouncil/ui/components"

export type LooperRewardsVariant = "inline" | "section" | "stat"

type LooperRewardsFrameProps = {
  variant: LooperRewardsVariant
  children: React.ReactNode
}

export const LooperRewardsFrame: React.FC<LooperRewardsFrameProps> = ({
  variant,
  children,
}) => {
  if (variant === "section") return <Paper p="l">{children}</Paper>
  if (variant === "stat") return <div>{children}</div>
  return children
}
