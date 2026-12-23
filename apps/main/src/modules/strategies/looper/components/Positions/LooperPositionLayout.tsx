import { ChartLine, ChartPie } from "@galacticcouncil/ui/assets/icons"
import {
  Card,
  CardBody,
  CardHeader,
  CardTitle,
  Icon,
  Stack,
  ToggleGroup,
  ToggleGroupItem,
} from "@galacticcouncil/ui/components"
import { useBreakpoints } from "@galacticcouncil/ui/theme"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { TwoColumnGrid } from "@/modules/layout/components/TwoColumnGrid"

type LooperPositionLayoutProps = {
  headline?: React.ReactNode
  chart: React.ReactNode
  activity: React.ReactNode
  details: React.ReactNode
  pair: React.ReactNode
}

export const LooperPositionLayout: React.FC<LooperPositionLayoutProps> = ({
  headline,
  chart,
  activity,
  details,
  pair,
}) => {
  const { t } = useTranslation(["common", "strategies"])
  const { gte } = useBreakpoints()
  const [tab, setTab] = useState<"stats" | "chart">("stats")

  const chartCard = (
    <Card>
      <CardHeader>
        <CardTitle>{t("strategies:looper.pnlHistory.title")}</CardTitle>
      </CardHeader>
      <CardBody>{chart}</CardBody>
    </Card>
  )
  const detailsCard = (
    <Card>
      <CardHeader>
        <CardTitle>{t("strategies:looper.positionPage.details")}</CardTitle>
      </CardHeader>
      {details}
    </Card>
  )

  if (gte("lg")) {
    return (
      <TwoColumnGrid template="sidebar" breakpoint="lg">
        <Stack gap="xl">
          {chartCard}
          {activity}
        </Stack>
        <Stack gap="xl">
          {detailsCard}
          {pair}
        </Stack>
      </TwoColumnGrid>
    )
  }

  return (
    <Stack gap="xl">
      {headline}
      <ToggleGroup
        type="single"
        fullWidth
        value={tab}
        onValueChange={(value) => value && setTab(value)}
      >
        <ToggleGroupItem value="stats">
          <Icon size="s" component={ChartPie} />
          {t("stats")}
        </ToggleGroupItem>
        <ToggleGroupItem value="chart">
          <Icon size="s" component={ChartLine} />
          {t("chart")}
        </ToggleGroupItem>
      </ToggleGroup>
      {tab === "chart" ? (
        chartCard
      ) : (
        <>
          {detailsCard}
          {pair}
          {activity}
        </>
      )}
    </Stack>
  )
}
