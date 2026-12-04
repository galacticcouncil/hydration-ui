import {
  Box,
  Grid,
  Paper,
  Separator,
  Stack,
  ToggleGroup,
  ToggleGroupItem,
} from "@galacticcouncil/ui/components"
import { useBreakpoints } from "@galacticcouncil/ui/theme"
import { pxToRem } from "@galacticcouncil/ui/utils"
import { FC, useState } from "react"
import { useTranslation } from "react-i18next"

import { PerpsChart } from "@/modules/perps/components/PerpsChart"
import { PerpsOrderBook } from "@/modules/perps/components/PerpsOrderBook"
import { SizeUnit } from "@/modules/perps/components/PerpsOrderTicket.utils"

/** Chart height beside the book; the book stretches to match the chart pane. */
const CHART_HEIGHT = 480

/** Below md one pane shows at a time, at this height; the chart gets it less its title row (20px). */
const PANE_HEIGHT = 320
const PANE_CHART_HEIGHT = 300

type Tab = "chart" | "book"

type Props = {
  symbol: string
  coin: string
  sizeUnit: SizeUnit
  onPriceSelect: (price: string) => void
}

export const PerpsChartBookCard: FC<Props> = ({
  symbol,
  coin,
  sizeUnit,
  onPriceSelect,
}) => {
  const { t } = useTranslation("perps")
  const { gte } = useBreakpoints()
  const [tab, setTab] = useState<Tab>("chart")

  const book = (
    <PerpsOrderBook
      symbol={symbol}
      coin={coin}
      sizeUnit={sizeUnit}
      onPriceSelect={onPriceSelect}
    />
  )

  if (gte("md")) {
    return (
      <Paper px="m" overflow="hidden">
        <Grid
          columns="minmax(0, 2fr) auto minmax(0, 1fr)"
          columnGap="m"
          rowGap="0"
        >
          <PerpsChart symbol={symbol} coin={coin} height={CHART_HEIGHT} />
          <Separator orientation="vertical" />
          {book}
        </Grid>
      </Paper>
    )
  }

  return (
    <Paper px="m" pt="m" overflow="hidden">
      <Stack gap="m">
        <ToggleGroup
          type="single"
          size="small"
          fullWidth
          value={tab}
          onValueChange={(value) => value && setTab(value)}
        >
          <ToggleGroupItem value="chart">
            {t("chart.tab.chart")}
          </ToggleGroupItem>
          <ToggleGroupItem value="book">{t("chart.tab.book")}</ToggleGroupItem>
        </ToggleGroup>
        {tab === "chart" ? (
          <PerpsChart symbol={symbol} coin={coin} height={PANE_CHART_HEIGHT} />
        ) : (
          <Box height={pxToRem(PANE_HEIGHT)}>{book}</Box>
        )}
      </Stack>
    </Paper>
  )
}
