import {
  Button,
  type ChipProps,
  Flex,
  Modal,
  ModalBody,
  ModalHeader,
  Separator,
  Stack,
  Text,
} from "@galacticcouncil/ui/components"
import { useBreakpoints } from "@galacticcouncil/ui/theme"
import { getToken, pxToRem } from "@galacticcouncil/ui/utils"
import { useCallback, useState } from "react"
import { useTranslation } from "react-i18next"

import { AddressTag } from "@/components/AddressTag"
import { AssetLogo } from "@/components/AssetLogo"
import { LooperActivityList } from "@/modules/strategies/looper/components/Positions/LooperActivityList"
import {
  type ClosedLooperPositionRow,
  type LooperPositionRow,
} from "@/modules/strategies/looper/utils/positions"

const TABS = ["details", "activity"] as const

type LooperPositionModalLayoutProps = {
  row: LooperPositionRow | ClosedLooperPositionRow
  renderChips: (size: ChipProps["size"]) => React.ReactNode
  renderChart: (isReady: boolean) => React.ReactNode
  details: React.ReactNode
  footer?: React.ReactNode
  onClose: () => void
}

export const LooperPositionModalLayout: React.FC<
  LooperPositionModalLayoutProps
> = ({ row, renderChips, renderChart, details, footer, onClose }) => {
  const { t } = useTranslation(["strategies", "common"])
  const { gte } = useBreakpoints()
  const isCompact = !gte("md")
  const [tab, setTab] = useState<(typeof TABS)[number]>("details")

  // the chart measures itself once, so wait until the modal has scaled in
  const [isModalOpen, setIsModalOpen] = useState(false)
  const modalRef = useCallback((modal: HTMLDivElement | null) => {
    if (!modal) return
    Promise.allSettled(
      modal.getAnimations().map(({ finished }) => finished),
    ).then(() => setIsModalOpen(true))
  }, [])

  const { position, collateral, debt } = row
  const title = `${collateral.symbol}/${debt.symbol}`
  const tabLabels = {
    details: t("common:details"),
    activity: t("looper.activity.title"),
  }

  return (
    <Modal
      variant="popup"
      ref={modalRef}
      open
      onOpenChange={onClose}
      centered
      disableAutoFocus
    >
      <ModalHeader
        title={title}
        customTitle={
          <Flex
            align={isCompact ? "center" : "flex-start"}
            gap="base"
            pr={pxToRem(40)}
          >
            <AssetLogo
              id={[collateral.logoId, debt.logoId]}
              size="medium"
              collapsed
            />
            <Stack gap="xs">
              <Flex align="center" gap="base" wrap>
                <Text
                  font="primary"
                  fs="h7"
                  fw={500}
                  lh={1}
                  color={getToken("text.high")}
                >
                  {title}
                </Text>
                {!isCompact && renderChips("small")}
              </Flex>
              <AddressTag
                label={t("looper.positionPage.position", { id: position.id })}
                address={position.address}
                linkType="contract"
              />
            </Stack>
          </Flex>
        }
        customHeader={
          isCompact && (
            <Flex align="center" gap="s" pt="l" wrap>
              {renderChips("large")}
            </Flex>
          )
        }
      />
      <ModalBody noPadding>
        {renderChart(isModalOpen)}
        <Separator />
        <Flex gap="base" p="l">
          {TABS.map((name) => (
            <Button
              key={name}
              variant={name === tab ? "secondary" : "muted"}
              size="small"
              aria-pressed={name === tab}
              onClick={() => setTab(name)}
            >
              {tabLabels[name]}
            </Button>
          ))}
        </Flex>
        <Separator />
        {tab === "details" ? details : <LooperActivityList row={row} />}
      </ModalBody>
      {footer}
    </Modal>
  )
}
