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
import { CollateralOptionList } from "@/modules/strategies/multiply/components/CollateralOptionList"
import {
  SNarrowStats,
  SWideStats,
} from "@/modules/strategies/multiply/components/CustomLoopWizard.styled"
import { DebtOptionList } from "@/modules/strategies/multiply/components/DebtOptionList"
import { PairRiskIndicator } from "@/modules/strategies/multiply/components/PairRiskIndicator"
import { NO_SEARCH } from "@/modules/strategies/multiply/components/StepList.utils"
import {
  findLoopGroup,
  findPairByAssets,
  type MultiplyPair,
} from "@/modules/strategies/multiply/config/pairs"
import {
  useCustomLoopsStore,
  useMultiplyPairs,
} from "@/modules/strategies/multiply/hooks/useCustomLoops"
import { useLoopFillHints } from "@/modules/strategies/multiply/hooks/useLoopFills"
import {
  getDebtOptions,
  type LoopOption,
  useLoopOptions,
} from "@/modules/strategies/multiply/hooks/useLoopOptions"
import { apyColor } from "@/modules/strategies/multiply/utils/apy"
import { summarizeCollaterals } from "@/modules/strategies/multiply/utils/loops"
import { getShownLeverage } from "@/modules/strategies/multiply/utils/trade"
import { useLooperSettings } from "@/states/looperSettings"

type Candidate = LoopOption & {
  fills: { fillsUpTo: number; unwindFills: boolean } | undefined
  existing: MultiplyPair | undefined
}

type CustomLoopWizardProps = {
  onClose: () => void
  onSelect: (pair: MultiplyPair) => void
}

export const CustomLoopWizard: React.FC<CustomLoopWizardProps> = ({
  onClose,
  onSelect,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const slippage = useLooperSettings((s) => s.slippage)
  const display = useResolveAssetDisplay()
  const { options } = useLoopOptions()
  const pairs = useMultiplyPairs()
  const add = useCustomLoopsStore((s) => s.add)

  const [step, setStep] = useState(0)
  const [collateralId, setCollateralId] = useState<string | null>(null)
  const [pickSlug, setPickSlug] = useState<string | null>(null)
  const [collateralSearch, setCollateralSearch] = useState(NO_SEARCH)
  const [debtSearch, setDebtSearch] = useState(NO_SEARCH)

  const symbol = (id: string) => display(id).symbol

  // quotes only the picked loop (8 router quotes), so the rows can't show
  // "can't be closed" until picked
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

  // the wizard offers only loops that can open
  const candidates: Candidate[] = (options ?? []).flatMap((option) => {
    if (option.unavailable) return []
    const fill = fills.get(option.pair.slug)
    const cantUnwind = fill ? !fill.unwindFills : false
    // known only once the loop is picked and probed
    const reason = cantUnwind
      ? t("multiply.unavailable.cantUnwind", {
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

  // ValueStats has no weight prop; sizes match its "small" value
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
          label: t("cards.multiply.maxApy"),
          value:
            pick.maxNetApy === null
              ? t("common:notAvailable")
              : t("common:percent.compact", { value: pick.maxNetApy * 100 }),
          color: apyColor(pick.maxNetApy),
        },
        {
          label: t("cards.multiply.maxLeverage"),
          value: t("cards.multiply.leverage", {
            value: getShownLeverage(pick.pair, pick.data.maxLeverage),
          }),
        },
        {
          label: t("multiply.details.liquidityAvailable"),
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
    // a pair a group covers opens under that group, not as a custom row
    const { collateralAssetId, debtAssetId } = pick.pair
    if (!pick.existing && !findLoopGroup(collateralAssetId, debtAssetId))
      add({
        collateralAssetId,
        debtAssetId,
      })
    onSelect(pick.existing ?? pick.pair)
    onClose()
  }

  // a step is done once it holds a pick; done steps can be reopened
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
      icon={assetId && <AssetLogo id={display(assetId).logoId} collapsed />}
      state={stepState(i)}
      title={t(`multiply.custom.step.${STEPS[i]}`)}
      description={
        (done[i] && summary) || t(`multiply.custom.hint.${STEPS[i]}`)
      }
    />
  )

  return (
    <Modal variant="popup" open onOpenChange={onClose}>
      <ModalHeader title={t("multiply.custom.title")} />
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
                      name={t("multiply.custom.pairSubtitle", {
                        collateral: symbol(pick.pair.collateralAssetId),
                        debt: symbol(pick.pair.debtAssetId),
                      })}
                    />
                  </AssetLabelFullContainer>
                  {pick.risk && (
                    <PairRiskIndicator
                      withLabel
                      risk={pick.risk}
                      collateral={symbol(pick.pair.collateralAssetId)}
                      debt={symbol(pick.pair.debtAssetId)}
                      hf={pick.data.maxLeverageHf}
                    />
                  )}
                </Flex>
                <Separator />
                {/* stat tiles when the card is wide, plain rows when narrow */}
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
                            label: t("multiply.custom.eMode"),
                            content: pick.collateralReserve.eModeLabel,
                          },
                        ]
                      : []),
                    {
                      label: t("multiply.pairDetails.largestFall"),
                      tooltip: t("multiply.pairDetails.largestFallTooltip", {
                        collateral: symbol(pick.pair.collateralAssetId),
                        debt: symbol(pick.pair.debtAssetId),
                      }),
                      content: percent(pick.risk?.largestFall ?? null),
                    },
                    {
                      label: t("multiply.pairDetails.penalty"),
                      tooltip: t("multiply.pairDetails.penaltyTooltip"),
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
      {/* not gated on the alert: the deposit form re-checks the fill at the real size */}
      {step === 2 && pick && (
        <ModalFooter>
          <Button size="large" width="100%" onClick={create}>
            {pick.existing
              ? t("multiply.custom.selectExisting")
              : t("multiply.custom.create")}
          </Button>
        </ModalFooter>
      )}
    </Modal>
  )
}

const STEPS = ["collateral", "borrow", "review"] as const
