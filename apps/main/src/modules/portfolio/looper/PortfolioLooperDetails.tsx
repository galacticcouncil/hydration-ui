import {
  Amount,
  Button,
  ModalHeader,
  Text,
} from "@galacticcouncil/ui/components"
import { Link } from "@tanstack/react-router"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { PortfolioLooperNetApy } from "@/modules/portfolio/looper/PortfolioLooperNetApy"
import { PortfolioLooperNetValue } from "@/modules/portfolio/looper/PortfolioLooperNetValue"
import { PortfolioLooperPnl } from "@/modules/portfolio/looper/PortfolioLooperPnl"
import { PortfolioLooperPosition } from "@/modules/portfolio/looper/PortfolioLooperPosition"
import {
  SAssetDetailMobileSeparator,
  SAssetDetailModalBody,
} from "@/modules/portfolio/overview/MyAssets/AssetDetailNativeMobileModal.styled"
import { LooperHealthFactor } from "@/modules/strategies/looper/components/Shared/LooperHealthFactor"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type PortfolioLooperDetailsProps = {
  readonly row: LooperPositionRow
}

export const PortfolioLooperDetails: FC<PortfolioLooperDetailsProps> = ({
  row,
}) => {
  const { t } = useTranslation(["common", "strategies"])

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
          label={t("strategies:looper.positions.pnl")}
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
        <Button variant="primary" size="large" asChild>
          <Link
            to="/strategies/looper/positions/$id"
            params={{ id: row.position.id.toString() }}
          >
            {t("manage")}
          </Link>
        </Button>
      </SAssetDetailModalBody>
    </>
  )
}
