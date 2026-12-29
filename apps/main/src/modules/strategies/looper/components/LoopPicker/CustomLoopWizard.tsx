import {
  Alert,
  AssetLabel,
  Box,
  Button,
  Collapsible,
  Flex,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  Paper,
  Separator,
  Stack,
  Summary,
  SummaryRowValue,
  Text,
  ValueStats,
  ValueStatsGroup,
  WizardStep,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { Fragment, useState } from "react"
import { useTranslation } from "react-i18next"

import { AssetLabelFullContainer } from "@/components/AssetLabelFull"
import { AssetLogo } from "@/components/AssetLogo"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { CollateralOptionList } from "@/modules/strategies/looper/components/LoopPicker/CollateralOptionList"
import {
  SNarrowStats,
  SWideStats,
} from "@/modules/strategies/looper/components/LoopPicker/CustomLoopWizard.styled"
import { DebtOptionList } from "@/modules/strategies/looper/components/LoopPicker/DebtOptionList"
import { NO_SEARCH } from "@/modules/strategies/looper/components/LoopPicker/StepList.utils"
import { PairRiskIndicator } from "@/modules/strategies/looper/components/Shared/PairRiskIndicator"
import {
  findLoopGroup,
  findPairByAssets,
  type LooperPair,
} from "@/modules/strategies/looper/config/pairs"
import {
  useCustomLoopsStore,
  useLooperPairs,
} from "@/modules/strategies/looper/hooks/useCustomLoops"
import { useLoopFillHints } from "@/modules/strategies/looper/hooks/useLoopFills"
import {
  getDebtOptions,
  type LoopOption,
  useLoopOptions,
} from "@/modules/strategies/looper/hooks/useLoopOptions"
import { apyColor } from "@/modules/strategies/looper/utils/apy"
import { summarizeCollaterals } from "@/modules/strategies/looper/utils/loops"
import {
  getShownLeverage,
  getTradeSide,
} from "@/modules/strategies/looper/utils/trade"
import { useLooperSettings } from "@/states/looperSettings"

type Candidate = LoopOption & {
  fills: { fillsUpTo: number; unwindFills: boolean } | undefined
  existing: LooperPair | undefined
}

type CustomLoopWizardProps = {
  onClose: () => void
  onSelect: (pair: LooperPair) => void
}

export const CustomLoopWizard: React.FC<CustomLoopWizardProps> = ({
  onClose,
  onSelect,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const slippage = useLooperSettings((s) => s.slippage)
  const display = useResolveAssetDisplay()
  const { options } = useLoopOptions()
  const pairs = useLooperPairs()
  const add = useCustomLoopsStore((s) => s.add)

  const [step, setStep] = useState(0)
  const [collateralId, setCollateralId] = useState<string | null>(null)
  const [pickSlug, setPickSlug] = useState<string | null>(null)
  const [collateralSearch, setCollateralSearch] = useState(NO_SEARCH)
  const [debtSearch, setDebtSearch] = useState(NO_SEARCH)

  const symbol = (id: string) => display(id).symbol

  const quoted = (options ?? []).filter((o) => o.pair.slug === pickSlug)
  const fills = useLoopFillHints(
    quoted.map((o) => ({
      pair: o.pair,
      prices: {
        collateralPriceUsd: Number(o.collateralReserve.priceInUsd),
        debtPriceUsd: Number(o.debtReserve.priceInUsd),
      },
    })),
  )

  const candidates: Candidate[] = (options ?? []).flatMap((option) => {
    if (option.unavailable) return []
    const fill = fills.get(option.pair.slug)
    const cantUnwind = fill ? !fill.unwindFills : false
    const reason = cantUnwind
      ? t("looper.unavailable.cantUnwind", {
          slippage,
        })
      : null
    return {
      ...option,
      unavailable: !!reason,
      reason,
      fills: fill,
      existing: findPairByAssets(
        pairs,
        option.pair.collateralAssetId,
        option.pair.debtAssetId,
      ),
    }
  })

  const collaterals = summarizeCollaterals(candidates)
  const debtLoops = getDebtOptions(candidates, collateralId)
  const pick = candidates.find((c) => c.pair.slug === pickSlug) ?? null

  const percent = (value: number | null) =>
    value === null
      ? t("common:notAvailable")
      : t("common:percent", { value: value * 100 })

  const stat = (
    label: string,
    value: string,
    color = getToken("text.high"),
  ) => (
    <ValueStats
      wrap
      size="small"
      label={label}
      customValue={
        <Text
          font="secondary"
          fs={["base", "h7"]}
          lh={1}
          fw={600}
          color={color}
        >
          {value}
        </Text>
      }
    />
  )

  const stats = pick
    ? [
        {
          label: t("cards.looper.maxApy"),
          value:
            pick.maxNetApy === null
              ? t("common:notAvailable")
              : t("cards.looper.apyAtLeverage", {
                  apy: pick.maxNetApy * 100,
                  leverage: getShownLeverage(
                    pick.pair,
                    pick.data.maxNetApyLeverage,
                  ),
                }),
          color: apyColor(pick.maxNetApy),
        },
        {
          label: t("cards.looper.maxLeverage"),
          value: t("cards.looper.leverage", {
            value: getShownLeverage(pick.pair, pick.data.maxLeverage),
          }),
        },
        {
          label: t("looper.details.liquidityAvailable"),
          value: t("common:currency.compact", {
            value:
              Number(pick.data.availableLiquidity) *
              Number(pick.debtReserve.priceInUsd),
          }),
        },
      ]
    : []

  const create = () => {
    if (!pick) return
    const { collateralAssetId, debtAssetId } = pick.pair
    if (!pick.existing && !findLoopGroup(collateralAssetId, debtAssetId))
      add({
        collateralAssetId,
        debtAssetId,
      })
    onSelect(pick.existing ?? pick.pair)
    onClose()
  }

  const done = [!!collateralId, !!pick, false]
  const stepState = (i: number) =>
    done[i] ? "done" : step === i ? "active" : "todo"
  const openStep = (i: number) => (open: boolean) => {
    if (open && (i === 0 || done[i - 1])) setStep(i)
  }

  const wizardStep = (
    i: 0 | 1 | 2,
    summary: string | null,
    assetId?: string | null,
  ) => (
    <WizardStep
      sx={{ paddingInline: "var(--modal-content-padding)" }}
      stepNumber={i + 1}
      icon={
        assetId && (
          <AssetLogo id={display(assetId).logoId} hideChain collapsed />
        )
      }
      state={stepState(i)}
      title={t(`looper.custom.step.${STEPS[i]}`)}
      description={(done[i] && summary) || t(`looper.custom.hint.${STEPS[i]}`)}
    />
  )

  return (
    <Modal variant="popup" open onOpenChange={onClose}>
      <ModalHeader title={t("looper.custom.title")} />
      <ModalBody scrollable={false} noPadding>
        <Collapsible
          open={step === 0}
          onOpenChange={openStep(0)}
          trigger={wizardStep(
            0,
            collateralId && symbol(collateralId),
            collateralId,
          )}
        >
          <CollateralOptionList
            collaterals={collaterals}
            selectedId={collateralId}
            search={collateralSearch}
            onSearch={setCollateralSearch}
            onSelect={(collateralAssetId) => {
              if (collateralId !== collateralAssetId) {
                setCollateralId(collateralAssetId)
                setPickSlug(null)
                setDebtSearch(NO_SEARCH)
              }
              setCollateralSearch(NO_SEARCH)
              setStep(1)
            }}
          />
        </Collapsible>

        <Separator />

        <Collapsible
          open={step === 1}
          onOpenChange={openStep(1)}
          trigger={wizardStep(
            1,
            pick && symbol(pick.pair.debtAssetId),
            pick?.pair.debtAssetId,
          )}
        >
          <DebtOptionList
            debts={debtLoops}
            selectedId={pick?.pair.debtAssetId ?? null}
            search={debtSearch}
            onSearch={setDebtSearch}
            onSelect={(c) => {
              setPickSlug(c.pair.slug)
              setDebtSearch(NO_SEARCH)
              setStep(2)
            }}
          />
        </Collapsible>

        <Separator />

        <Collapsible
          open={step === 2}
          onOpenChange={openStep(2)}
          trigger={wizardStep(2, null)}
        >
          {pick && (
            <Stack gap="l" p="var(--modal-content-padding)" pt={0}>
              <Paper
                shadow={false}
                bg="dim"
                sx={{ containerType: "inline-size" }}
              >
                <Flex align="center" justify="space-between" gap="m" p="xl">
                  <AssetLabelFullContainer>
                    <AssetLogo
                      id={[
                        display(pick.pair.collateralAssetId).logoId,
                        display(pick.pair.debtAssetId).logoId,
                      ]}
                      collapsed
                    />
                    <AssetLabel
                      symbol={`${symbol(pick.pair.collateralAssetId)} / ${symbol(pick.pair.debtAssetId)}`}
                      name={t("looper.custom.pairSubtitle", {
                        collateral: symbol(pick.pair.collateralAssetId),
                        debt: symbol(pick.pair.debtAssetId),
                      })}
                    />
                  </AssetLabelFullContainer>
                  {pick.risk && (
                    <Flex align="center" gap="s">
                      <Text fs="p6" color={getToken("text.low")}>
                        {t("looper.risk.atMaxLeverage")}
                      </Text>
                      <PairRiskIndicator
                        withLabel
                        risk={pick.risk}
                        collateral={symbol(pick.pair.collateralAssetId)}
                        debt={symbol(pick.pair.debtAssetId)}
                        hf={pick.data.maxLeverageHf}
                        isShort={getTradeSide(pick.pair) === "short"}
                      />
                    </Flex>
                  )}
                </Flex>
                <Separator />
                <SNarrowStats>
                  <Summary
                    px="xl"
                    withTrailingSeparator
                    separator={<Separator mx="-xl" />}
                    rows={stats.map(({ label, value, color }) => ({
                      label,
                      content: (
                        <SummaryRowValue color={color}>{value}</SummaryRowValue>
                      ),
                    }))}
                  />
                </SNarrowStats>
                <SWideStats>
                  <Box p="xl">
                    <ValueStatsGroup>
                      {stats.map(({ label, value, color }) => (
                        <Fragment key={label}>
                          {stat(label, value, color)}
                        </Fragment>
                      ))}
                    </ValueStatsGroup>
                  </Box>
                  <Separator />
                </SWideStats>
                <Summary
                  px="xl"
                  separator={<Separator mx="-xl" />}
                  rows={[
                    ...(pick.pair.eMode !== 0
                      ? [
                          {
                            label: t("looper.custom.eMode"),
                            content: pick.collateralReserve.eModeLabel,
                          },
                        ]
                      : []),
                    {
                      label: t("looper.pairDetails.largestFall"),
                      tooltip: t("looper.pairDetails.largestFallTooltip", {
                        collateral: symbol(pick.pair.collateralAssetId),
                        debt: symbol(pick.pair.debtAssetId),
                      }),
                      content: percent(pick.risk?.largestFall ?? null),
                    },
                    {
                      label: t("looper.pairDetails.penalty"),
                      tooltip: t("looper.pairDetails.penaltyTooltip"),
                      content: percent(
                        Number(
                          pick.pair.eMode !== 0 &&
                            pick.collateralReserve.eModeCategoryId ===
                              pick.pair.eMode
                            ? pick.collateralReserve.eModeLiquidationBonus
                            : pick.collateralReserve.liquidationBonus,
                        ),
                      ),
                    },
                  ]}
                />
              </Paper>
              {pick.reason && (
                <Alert variant="warning" description={pick.reason} />
              )}
            </Stack>
          )}
        </Collapsible>
      </ModalBody>
      {step === 2 && pick && (
        <ModalFooter>
          <Button size="large" width="100%" onClick={create}>
            {pick.existing
              ? t("looper.custom.selectExisting")
              : t("looper.custom.create")}
          </Button>
        </ModalFooter>
      )}
    </Modal>
  )
}

const STEPS = ["collateral", "borrow", "review"] as const
