import { MoveUpRight } from "@galacticcouncil/ui/assets/icons"
import {
  Card,
  CardBody,
  CardHeader,
  CardTitle,
  ExternalLink,
  Flex,
  Icon,
  ProgressBar,
  Separator,
  Stack,
  Summary,
  SummaryRow,
  Text,
  ValueStats,
  ValueStatsGroup,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { type FC } from "react"
import { useTranslation } from "react-i18next"

import { HODLAR } from "@/modules/strategies/hodlar/config/deployment"
import {
  type HodlarState,
  useHodlarWallet,
} from "@/modules/strategies/hodlar/hooks/useHodlar"
import { useHodlarEarnings } from "@/modules/strategies/hodlar/hooks/useHodlarEarnings"
import { useWithdrawalDelay } from "@/modules/strategies/hodlar/hooks/useWithdrawalDelay"
import { valueOf } from "@/modules/strategies/hodlar/utils/quote"
import { scaleHuman } from "@/utils/formatting"

type HodlarDetailsProps = { vault: HodlarState }

export const HodlarDetails: FC<HodlarDetailsProps> = ({ vault }) => {
  const { t } = useTranslation(["strategies", "common"])
  const { data: wallet } = useHodlarWallet(HODLAR)
  const earnings = useHodlarEarnings(vault, wallet?.shares)
  const units = (amount: bigint) =>
    t("hodlar.hollar", { value: scaleHuman(amount, 18) })
  const delay = useWithdrawalDelay(vault.delay)
  const used = vault.active + vault.queued
  const progress = vault.cap ? Number((used * 10000n) / vault.cap) / 100 : 0
  return (
    <>
      {wallet && (
        <Card>
          <CardHeader>
            <CardTitle>{t("position.title")}</CardTitle>
          </CardHeader>
          <CardBody>
            <ValueStatsGroup>
              <ValueStats
                label="HODLAR"
                value={t("common:number", {
                  value: scaleHuman(wallet.shares, 18),
                })}
                wrap
              />
              <ValueStats
                label={t("hodlar.positionValue")}
                value={units(
                  valueOf(wallet.shares, vault.active, vault.supply),
                )}
                wrap
              />
              {earnings && (
                <ValueStats
                  label={t(
                    earnings.sinceWithdrawal
                      ? "hodlar.earnedSinceWithdrawal"
                      : "hodlar.earnedSinceDeposit",
                  )}
                  value={units(earnings.earned)}
                  wrap
                />
              )}
            </ValueStatsGroup>
          </CardBody>
        </Card>
      )}
      <Card>
        <CardHeader>
          <CardTitle>{t("details.title")}</CardTitle>
        </CardHeader>
        <CardBody>
          <Stack gap="xl">
            <ValueStatsGroup>
              <ValueStats
                label={t("hodlar.apr")}
                customValue={
                  <Text
                    fs="h5"
                    font="primary"
                    fw={600}
                    color={getToken("accents.success.emphasis")}
                  >
                    {t("common:percent", { value: Number(vault.apr) / 100 })}
                  </Text>
                }
                wrap
              />
              <ValueStats
                label={t("hodlar.price")}
                value={t("hodlar.priceValue", {
                  value: scaleHuman(vault.price, 18),
                })}
                wrap
              />
              <ValueStats label={t("hodlar.wait")} value={delay} wrap />
            </ValueStatsGroup>
            <Separator />
            <Stack gap="base">
              <Flex justify="space-between" gap="s" wrap>
                <Text fs="p4" fw={500}>
                  {t("hodlar.cap")}
                </Text>
                <Text fs="p4" color={getToken("text.medium")}>
                  {t("hodlar.capUsage", {
                    used: scaleHuman(used, 18),
                    cap: scaleHuman(vault.cap, 18),
                  })}
                </Text>
              </Flex>
              <ProgressBar variant="accent" value={progress} />
            </Stack>
            <Summary>
              <SummaryRow
                label={t("hodlar.available")}
                content={units(vault.available)}
              />
              <SummaryRow
                label={t("hodlar.queued")}
                content={units(vault.queued)}
              />
              <SummaryRow
                label={t("hodlar.liquidity")}
                content={units(vault.idle + vault.room)}
              />
            </Summary>
          </Stack>
        </CardBody>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("about.title", { suffix: "HODLAR" })}</CardTitle>
        </CardHeader>
        <CardBody>
          <Stack gap="l">
            <Text fs="p4" color={getToken("text.medium")}>
              {t("hodlar.about")}
            </Text>
            <Text fs="p4" color={getToken("text.medium")}>
              {t("hodlar.exit", { delay })}
            </Text>
            <ExternalLink href="https://hodlar.lark.hydration.cloud">
              <Flex gap="xs" align="center">
                {t("hodlar.board")}
                <Icon component={MoveUpRight} size="s" />
              </Flex>
            </ExternalLink>
          </Stack>
        </CardBody>
      </Card>
    </>
  )
}
