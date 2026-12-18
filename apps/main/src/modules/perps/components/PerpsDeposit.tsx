import {
  Button,
  Flex,
  Modal,
  ModalBody,
  ModalHeader,
  Stack,
  Text,
} from "@galacticcouncil/ui/components"
import { FC, useEffect, useState } from "react"
import { useTranslation } from "react-i18next"

import { PerpsDepositHydration } from "@/modules/perps/components/PerpsDepositHydration"
import { PerpsTransfer } from "@/modules/perps/components/PerpsTransfer"
import { PerpsWithdraw } from "@/modules/perps/components/PerpsWithdraw"

export type DepositTab = "hydration" | "withdraw" | "transfer"

const TABS: readonly DepositTab[] = ["hydration", "withdraw", "transfer"]

type PerpsDepositProps = {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  /** The tab shown each time the modal opens. */
  readonly initialTab?: DepositTab
}

/**
 * Moves funds between Hydration and the Hyperliquid account. Hyperliquid keeps
 * spot and perps balances apart, so the spot ↔ perps transfer sits beside it.
 */
export const PerpsDeposit: FC<PerpsDepositProps> = ({
  open,
  onOpenChange,
  initialTab = "hydration",
}) => {
  const { t } = useTranslation("perps")
  const [tab, setTab] = useState<DepositTab>(initialTab)

  useEffect(() => {
    if (open) setTab(initialTab)
  }, [open, initialTab])

  const close = () => onOpenChange(false)

  return (
    <Modal variant="popup" open={open} onOpenChange={onOpenChange}>
      <ModalHeader
        title={t(tab === "withdraw" ? "withdraw.title" : "deposit.title")}
      />
      <ModalBody>
        <Stack gap="m">
          <Flex gap="xs">
            {TABS.map((key) => (
              <Button
                key={key}
                size="small"
                variant={key === tab ? "secondary" : "muted"}
                onClick={() => setTab(key)}
                flex={1}
              >
                <Text fs="p6" font="mono">
                  {t(`deposit.tab.${key}`)}
                </Text>
              </Button>
            ))}
          </Flex>

          {tab === "hydration" && <PerpsDepositHydration onSubmitted={close} />}
          {tab === "withdraw" && <PerpsWithdraw />}
          {tab === "transfer" && <PerpsTransfer onDone={close} />}
        </Stack>
      </ModalBody>
    </Modal>
  )
}
