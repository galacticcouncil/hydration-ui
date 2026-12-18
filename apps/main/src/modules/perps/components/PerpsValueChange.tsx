import { ArrowRight } from "@galacticcouncil/ui/assets/icons"
import { Flex, Icon } from "@galacticcouncil/ui/components"
import { FC, ReactNode } from "react"

type Props = {
  before: ReactNode
  /** Without it, only `before` shows. */
  after?: ReactNode
}

/** `before → after`, as in money-market's HealthFactorChange. */
export const PerpsValueChange: FC<Props> = ({ before, after }) => (
  <Flex gap="s" align="center" justify="flex-end" wrap>
    <span>{before}</span>
    {after !== undefined && (
      <>
        <Icon component={ArrowRight} size="s" />
        <span>{after}</span>
      </>
    )}
  </Flex>
)
