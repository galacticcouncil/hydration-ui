import {
  Amount,
  Button,
  Flex,
  ModalHeader,
  Text,
} from "@galacticcouncil/ui/components"
import { ChartLine } from "lucide-react"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { type PortfolioLooperActionsProps } from "@/modules/portfolio/looper/PortfolioLooperActions"
import { getPortfolioLooperActions } from "@/modules/portfolio/looper/PortfolioLooperActions.utils"
import { PortfolioLooperActionsMenu } from "@/modules/portfolio/looper/PortfolioLooperActionsMenu"
import { PortfolioLooperNetApy } from "@/modules/portfolio/looper/PortfolioLooperNetApy"
import { PortfolioLooperNetValue } from "@/modules/portfolio/looper/PortfolioLooperNetValue"
import { PortfolioLooperPnl } from "@/modules/portfolio/looper/PortfolioLooperPnl"
import { PortfolioLooperPosition } from "@/modules/portfolio/looper/PortfolioLooperPosition"
import {
  SAssetDetailMobileSeparator,
  SAssetDetailModalBody,
} from "@/modules/portfolio/overview/MyAssets/AssetDetailNativeMobileModal.styled"
import { LooperHealthFactor } from "@/modules/strategies/looper/components/Shared/LooperHealthFactor"
import { LooperPnlLabel } from "@/modules/strategies/looper/components/Shared/LooperPnlLabel"

export const PortfolioLooperDetails: FC<PortfolioLooperActionsProps> = ({
  row,
  isExiting,
  onAction,
}) => {
  const { t } = useTranslation(["common", "strategies"])
  const actions = getPortfolioLooperActions(row)

  return (
    <>
      <ModalHeader
        title={`${row.collateral.symbol}/${row.debt.symbol}`}
        customTitle={<PortfolioLooperPosition row={row} />}
      />
      <SAssetDetailModalBody>
        <PortfolioLooperNetValue
          row={row}
          label={t("strategies:looper.positions.netValue")}
        />
        <SAssetDetailMobileSeparator />
        <Amount
          variant="horizontalLabel"
          label={<LooperPnlLabel isApprox={row.pnl?.isApprox} />}
          value={<PortfolioLooperPnl row={row} align="flex-end" />}
        />
        <Amount
          variant="horizontalLabel"
          label={t("strategies:looper.open.netApy")}
          value={<PortfolioLooperNetApy row={row} />}
        />
        <Amount
          variant="horizontalLabel"
          label={t("healthFactor")}
          value={
            <Text as="span" fs="p4" fw={500} lh={1}>
              <LooperHealthFactor value={row.healthFactor} />
            </Text>
          }
        />
        <Flex gap="base" justify="flex-end">
          {actions.length > 0 && (
            <PortfolioLooperActionsMenu
              row={row}
              actions={actions}
              onAction={onAction}
              size="large"
            >
              <Button
                variant="primary"
                size="large"
                sx={{ flex: 1 }}
                disabled={isExiting}
              >
                {t("manage")}
              </Button>
            </PortfolioLooperActionsMenu>
          )}
          {row.kind === "directional" && (
            <Button
              variant="tertiary"
              outline
              size="large"
              icon={ChartLine}
              aria-label={t("strategies:looper.pnlHistory.show")}
              onClick={() =>
                onAction({ action: "detail", position: row.position })
              }
            />
          )}
        </Flex>
      </SAssetDetailModalBody>
    </>
  )
}
