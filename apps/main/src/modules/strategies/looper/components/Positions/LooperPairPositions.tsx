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
  Skeleton,
  Stack,
  Text,
  Tooltip,
  ValueStats,
} from "@galacticcouncil/ui/components"
import { useBreakpoints } from "@galacticcouncil/ui/theme"
import { getToken, pxToRem } from "@galacticcouncil/ui/utils"
import { ArrowUpFromLine, ChevronRight, X } from "lucide-react"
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
  SPnlToggle,
  SPositionActions,
  SPositionHeader,
  SPositionValue,
  SStats,
} from "@/modules/strategies/looper/components/Positions/LooperPairPositions.styled"
import { LooperPositionDetailModal } from "@/modules/strategies/looper/components/Positions/LooperPositionDetailModal"
import { LooperLeverageChip } from "@/modules/strategies/looper/components/Shared/LooperLeverageChip"
import { LooperPnlBreakdown } from "@/modules/strategies/looper/components/Shared/LooperPnlBreakdown"
import { LooperPositionStatus } from "@/modules/strategies/looper/components/Shared/LooperPositionStatus"
import { SMenuLabelText } from "@/modules/strategies/looper/components/Shared/MenuLabelText.styled"
import { NetApyValue } from "@/modules/strategies/looper/components/Shared/NetApyValue"
import { useFormatPnl } from "@/modules/strategies/looper/hooks/useFormatPnl"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { useLooperPositionWrites } from "@/modules/strategies/looper/hooks/useLooperPositionWrites"
import { pnlColor, type PnlUnit } from "@/modules/strategies/looper/utils/pnl"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type LooperPairPositionsProps = {
  rows: [LooperPositionRow, ...LooperPositionRow[]]
  pnlUnit: PnlUnit
  onPnlUnitToggle: () => void
}

export const LooperPairPositions: React.FC<LooperPairPositionsProps> = ({
  rows,
  pnlUnit,
  onPnlUnitToggle,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const formatPnl = useFormatPnl()
  const { isMobile } = useBreakpoints()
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
          pnl,
          netApy,
          supplyApy,
          borrowApy,
          shownSize,
        } = row
        const isBusy = status !== "active" && status !== "paused"

        const statusChip = <LooperPositionStatus row={row} />

        const cur = (value: number, symbol: string, signed = false) =>
          t("common:currency", {
            prefix: signed && value > 0 ? "+" : "",
            value,
            symbol,
          })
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
                  <Stack gap="xs">
                    <Flex align="center" gap="xl">
                      <SPositionValue>
                        <Text
                          fs="p4"
                          fw={500}
                          lh={1}
                          color={getToken("text.high")}
                        >
                          {cur(shownSize.amount ?? 0, shownSize.symbol)}
                        </Text>
                        <LooperLeverageChip row={row} />
                        <Text fs="p6" lh={1} color={getToken("text.low")}>
                          {t("common:currency", {
                            value: shownSize.usd ?? 0,
                          })}
                        </Text>
                      </SPositionValue>
                      {status === "paused" && statusChip}
                    </Flex>
                  </Stack>
                }
                columns={1}
                breakpoint={POSITION_ROW_BREAKPOINT}
                rowColumns={POSITION_ROW_COLUMNS}
                stats={
                  <SStats>
                    <ValueStats
                      wrap
                      size="small"
                      font="secondary"
                      label={t("looper.positions.pnl")}
                      customValue={
                        row.isPnlLoading ? (
                          <Text fs="p3" lh={1}>
                            <Skeleton width="4em" height="1em" />
                          </Text>
                        ) : (
                          // clicks here, the tooltip's too, don't open the position
                          <Flex
                            width="fit-content"
                            onClick={(e) => e.stopPropagation()}
                            onKeyDown={(e) => e.stopPropagation()}
                          >
                            <Tooltip
                              side="left"
                              maxWidth={pxToRem(288)}
                              // on mobile a tap switches the unit; the position's
                              // modal has the breakdown
                              text={
                                pnl &&
                                !isMobile && (
                                  <LooperPnlBreakdown row={row} pnl={pnl} />
                                )
                              }
                              asChild
                            >
                              <SPnlToggle
                                type="button"
                                aria-description={
                                  pnlUnit === "usd"
                                    ? t("looper.positions.pnlShowPercent")
                                    : t("looper.positions.pnlShowUsd")
                                }
                                onClick={onPnlUnitToggle}
                              >
                                {!pnl ? (
                                  <Text fs="p3" fw={500} lh={1}>
                                    {t("common:notAvailable")}
                                  </Text>
                                ) : pnlUnit === "usd" ? (
                                  <Text fs="p3" fw={500} lh={1}>
                                    {formatPnl(pnl.usd, "usd", pnl.isApprox)}
                                  </Text>
                                ) : (
                                  <Text
                                    fs="p3"
                                    fw={500}
                                    lh={1}
                                    color={pnlColor(pnl.percent)}
                                  >
                                    {formatPnl(
                                      pnl.percent,
                                      "percent",
                                      pnl.isApprox,
                                    )}
                                  </Text>
                                )}
                              </SPnlToggle>
                            </Tooltip>
                          </Flex>
                        )
                      }
                    />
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
                                    <MenuItemIcon component={ArrowUpFromLine} />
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
                                    <MenuItemIcon component={X} />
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
          pnlUnit={pnlUnit}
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
