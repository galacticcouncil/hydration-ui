import { Ellipsis } from "@galacticcouncil/ui/assets/icons"
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Flex,
  Icon,
  LoadingButton,
  MenuItemIcon,
  MenuItemLabel,
  MenuSelectionItem,
  Paper,
  PositionCard,
  Text,
  ValueStats,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { ChevronRight, CircleMinus, CircleX } from "lucide-react"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { AssetLogo } from "@/components/AssetLogo"
import {
  type LooperPositionAction,
  LooperPositionModals,
} from "@/modules/strategies/looper/components/ManagePosition/LooperPositionModals"
import {
  POSITION_ROW_BREAKPOINT,
  POSITION_ROW_COLUMNS,
  SPositionActions,
  SPositionHeader,
  SPositionValue,
  SStats,
} from "@/modules/strategies/looper/components/Positions/LooperPairPositions.styled"
import { LooperPositionDetailModal } from "@/modules/strategies/looper/components/Positions/LooperPositionDetailModal"
import { LooperPositionPnl } from "@/modules/strategies/looper/components/Positions/LooperPositionPnl"
import { LooperLeverageChip } from "@/modules/strategies/looper/components/Shared/LooperLeverageChip"
import { LooperPositionStatus } from "@/modules/strategies/looper/components/Shared/LooperPositionStatus"
import { SMenuLabelText } from "@/modules/strategies/looper/components/Shared/MenuLabelText.styled"
import { NetApyValue } from "@/modules/strategies/looper/components/Shared/NetApyValue"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { useLooperPositionWrites } from "@/modules/strategies/looper/hooks/useLooperPositionWrites"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type LooperPairPositionsProps = {
  rows: [LooperPositionRow, ...LooperPositionRow[]]
}

export const LooperPairPositions: React.FC<LooperPairPositionsProps> = ({
  rows,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const writes = useLooperPositionWrites()
  const [detailId, setDetailId] = useState<bigint | null>(null)
  const [modal, setModal] = useState<{
    kind: LooperPositionAction
    position: LooperPosition
  } | null>(null)

  const [{ collateral, debt }] = rows
  const isExiting = writes.withdraw.isPending || writes.close.isPending
  const modalRow = rows.find(
    ({ position }) => position.id === modal?.position.id,
  )
  const detailRow = rows.find(({ position }) => position.id === detailId)

  return (
    <>
      {rows.map((row) => {
        const {
          position,
          status,
          side,
          netApy,
          supplyApy,
          borrowApy,
          shownSize,
        } = row
        const isBusy = status !== "active" && status !== "paused"

        const statusChip = <LooperPositionStatus row={row} />

        const sizeAmount = t("common:currency", {
          value: shownSize.amount ?? 0,
          symbol: shownSize.symbol,
        })
        const sizeUsd = t("common:currency", { value: shownSize.usd ?? 0 })
        const openDetail = () => setDetailId(position.id)

        return (
          <Paper
            key={position.id.toString()}
            bg="dim"
            shadow={false}
            borderRadius="m"
            hoverable
          >
            <SPositionHeader
              role="button"
              tabIndex={0}
              aria-haspopup="dialog"
              onClick={openDetail}
              onKeyDown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return
                e.preventDefault()
                openDetail()
              }}
            >
              <PositionCard
                logo={
                  <AssetLogo
                    id={[collateral.logoId, debt.logoId]}
                    size="medium"
                    collapsed
                  />
                }
                symbol={
                  <Flex align="center" gap="base">
                    <SPositionValue>
                      <Text
                        fs="p4"
                        fw={500}
                        lh={1}
                        color={getToken("text.high")}
                      >
                        {side ? sizeUsd : sizeAmount}
                      </Text>
                      <LooperLeverageChip row={row} />
                      <Text fs="p6" lh={1} color={getToken("text.low")}>
                        {side ? sizeAmount : sizeUsd}
                      </Text>
                    </SPositionValue>
                    {status === "paused" && statusChip}
                  </Flex>
                }
                columns={1}
                breakpoint={POSITION_ROW_BREAKPOINT}
                rowColumns={POSITION_ROW_COLUMNS}
                stats={
                  <SStats>
                    <LooperPositionPnl row={row} />
                    <ValueStats
                      wrap
                      size="small"
                      font="secondary"
                      label={t("looper.open.netApy")}
                      customValue={
                        <Text fs="p3" fw={500} lh={1}>
                          {netApy !== null &&
                          supplyApy !== null &&
                          borrowApy !== null ? (
                            <NetApyValue
                              leverage={row.leverage}
                              collateral={collateral}
                              debt={debt}
                              supplyApy={supplyApy}
                              borrowApy={borrowApy}
                              netApy={netApy}
                            />
                          ) : (
                            t("common:notAvailable")
                          )}
                        </Text>
                      }
                    />
                  </SStats>
                }
                cta={
                  <Flex align="center" gap="m">
                    <Flex
                      align="center"
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => e.stopPropagation()}
                    >
                      {isBusy ? (
                        statusChip
                      ) : (
                        <SPositionActions>
                          {status === "paused" && (
                            <LoadingButton
                              size="small"
                              isLoading={writes.resume.isPending}
                              onClick={() => writes.resume.mutate(position)}
                            >
                              {t("looper.action.resume")}
                            </LoadingButton>
                          )}
                          {row.canDeposit && (
                            <Button
                              variant="secondary"
                              size="small"
                              onClick={() =>
                                setModal({ kind: "deposit", position })
                              }
                            >
                              {t("common:add")}
                            </Button>
                          )}
                          {row.canExit && (
                            <DropdownMenu modal={false}>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  variant="tertiary"
                                  outline
                                  size="small"
                                  icon={Ellipsis}
                                  aria-label={t("common:actions")}
                                  disabled={isExiting}
                                />
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" size="small">
                                <DropdownMenuItem asChild>
                                  <MenuSelectionItem
                                    variant="filterLink"
                                    onClick={() =>
                                      setModal({ kind: "withdraw", position })
                                    }
                                  >
                                    <MenuItemIcon component={CircleMinus} />
                                    <MenuItemLabel>
                                      <SMenuLabelText>
                                        {t("common:withdraw")}
                                      </SMenuLabelText>
                                    </MenuItemLabel>
                                  </MenuSelectionItem>
                                </DropdownMenuItem>
                                <DropdownMenuItem asChild>
                                  <MenuSelectionItem
                                    variant="filterLink"
                                    onClick={() =>
                                      setModal({ kind: "close", position })
                                    }
                                  >
                                    <MenuItemIcon component={CircleX} />
                                    <MenuItemLabel>
                                      <SMenuLabelText>
                                        {t("common:close")}
                                      </SMenuLabelText>
                                    </MenuItemLabel>
                                  </MenuSelectionItem>
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          )}
                        </SPositionActions>
                      )}
                    </Flex>
                    <Icon
                      component={ChevronRight}
                      size="m"
                      color={getToken("text.low")}
                      aria-hidden
                    />
                  </Flex>
                }
              />
            </SPositionHeader>
          </Paper>
        )
      })}

      {detailRow && (
        <LooperPositionDetailModal
          row={detailRow}
          writes={writes}
          onClose={() => setDetailId(null)}
        />
      )}
      {modal && modalRow && (
        <LooperPositionModals
          action={modal.kind}
          positionAtOpen={modal.position}
          row={modalRow}
          writes={writes}
          onClose={() => setModal(null)}
        />
      )}
    </>
  )
}
