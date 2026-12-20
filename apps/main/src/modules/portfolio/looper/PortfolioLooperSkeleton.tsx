import {
  DataTable,
  Separator,
  Stack,
  TableContainer,
  Text,
  ValueStats,
} from "@galacticcouncil/ui/components"
import { useBreakpoints } from "@galacticcouncil/ui/theme"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { usePortfolioLooperColumns } from "@/modules/portfolio/looper/PortfolioLooper.columns"
import {
  SPortfolioOverviewStat,
  SPortfolioPaper,
  SPortfolioTableWrapper,
} from "@/modules/portfolio/overview/PortfolioOverview.styled"
import { PortfolioStats } from "@/modules/portfolio/overview/PortfolioStats"

export const PortfolioLooperSkeleton: FC = () => {
  const { t } = useTranslation(["wallet", "strategies"])
  const { isMobile } = useBreakpoints()
  const columns = usePortfolioLooperColumns()
  const labels = [
    t("strategies:looper.positions.netValue"),
    t("strategies:looper.positions.exposure"),
    t("looper.lowestHealthFactor"),
  ]

  return (
    <Stack gap="l">
      <Text as="h2" font="primary" fs="h7" fw={500}>
        {t("looper.title")}
      </Text>
      <SPortfolioPaper>
        <PortfolioStats count={labels.length}>
          {labels.map((label) => (
            <SPortfolioOverviewStat key={label}>
              <ValueStats wrap size="small" label={label} isLoading />
            </SPortfolioOverviewStat>
          ))}
        </PortfolioStats>
        <Separator />
        <SPortfolioTableWrapper>
          <TableContainer>
            <DataTable
              isLoading
              skeletonRowCount={3}
              data={[]}
              columns={columns}
              size="small"
              fixedLayout={!isMobile}
            />
          </TableContainer>
        </SPortfolioTableWrapper>
      </SPortfolioPaper>
    </Stack>
  )
}
