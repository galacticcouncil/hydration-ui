import { Chip, Flex, Icon, Stack, Text } from "@galacticcouncil/ui/components"
import { getToken, pxToRem } from "@galacticcouncil/ui/utils"
import { ChevronRight, RotateCw } from "lucide-react"
import { Trans, useTranslation } from "react-i18next"

import { AssetLogo } from "@/components/AssetLogo"
import { useAssetColor } from "@/hooks/useAssetColor"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import {
  SStep,
  SStepArrow,
  SStepConnector,
  SStepIcon,
  SStepLine,
  SSteps,
  SStepText,
  SStepTrack,
} from "@/modules/strategies/looper/components/PairDetails/HowItWorks.styled"

type HowItWorksProps = {
  collateralAssetId: string
  debtAssetId: string
}

export const HowItWorks: React.FC<HowItWorksProps> = ({
  collateralAssetId,
  debtAssetId,
}) => {
  const { t } = useTranslation("strategies")
  const display = useResolveAssetDisplay()
  const getAssetColor = useAssetColor()
  const collateral = display(collateralAssetId)
  const debt = display(debtAssetId)

  const steps = [
    {
      key: "supply" as const,
      icon: (
        <AssetLogo id={collateral.logoId} size="small" hideChain collapsed />
      ),
    },
    {
      key: "borrow" as const,
      icon: <AssetLogo id={debt.logoId} size="small" hideChain collapsed />,
    },
    {
      key: "repeat" as const,
      icon: (
        <Icon
          component={RotateCw}
          size="m"
          color={getToken("accents.info.onPrimary")}
        />
      ),
    },
  ]

  return (
    <Stack gap="l" align="center" sx={{ containerType: "inline-size" }}>
      <SSteps width="100%">
        {steps.map(({ key, icon }, i) => {
          const isLast = i === steps.length - 1
          return (
            <SStep key={key}>
              <SStepTrack align="center" color={getToken("text.low")}>
                <SStepLine visibility={i ? undefined : "hidden"} />
                <SStepArrow
                  component={ChevronRight}
                  size="s"
                  ml="-s"
                  visibility={i ? undefined : "hidden"}
                />
                <SStepIcon
                  align="center"
                  justify="center"
                  size={pxToRem(40)}
                  borderRadius="full"
                  bg={getToken("controls.dim.base")}
                  flexShrink={0}
                >
                  {icon}
                </SStepIcon>
                <SStepLine mr="s" visibility={isLast ? "hidden" : undefined} />
                {!isLast && (
                  <SStepConnector
                    flex={1}
                    width="1px"
                    my="s"
                    bg={getToken("details.separators")}
                  />
                )}
              </SStepTrack>
              <SStepText gap="s" pb={isLast ? 0 : "l"}>
                <Text fs="p4" fw={600} color={getToken("text.high")}>
                  {t(`looper.pairDetails.step.${key}`)}
                </Text>
                <Text fs="p5" color={getToken("text.medium")}>
                  <Trans
                    t={t}
                    i18nKey={`looper.pairDetails.step.${key}Text`}
                    values={{
                      collateral: collateral.symbol,
                      debt: debt.symbol,
                    }}
                    components={[
                      <Text
                        key="collateral"
                        as="span"
                        fw={500}
                        color={getAssetColor(collateralAssetId)}
                      />,
                      <Text
                        key="debt"
                        as="span"
                        fw={500}
                        color={getAssetColor(debtAssetId)}
                      />,
                    ]}
                  />
                </Text>
              </SStepText>
            </SStep>
          )
        })}
      </SSteps>
      <Chip
        variant="tertiary"
        size="small"
        rounded
        sx={{ bg: getToken("surfaces.containers.dim.dimOnHigh") }}
      >
        <Flex align="center" gap="xs">
          <Icon component={RotateCw} size="xs" />
          {t("looper.pairDetails.repeatsUntil")}
        </Flex>
      </Chip>
    </Stack>
  )
}
