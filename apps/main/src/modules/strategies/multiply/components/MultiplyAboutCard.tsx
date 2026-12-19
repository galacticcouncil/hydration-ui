import {
  Card,
  CardBody,
  CardHeader,
  CardTitle,
  Collapsible,
  Flex,
  Separator,
  Stack,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { Markdown } from "@/components/Markdown"
import { SAboutStep } from "@/modules/strategies/multiply/components/MultiplyAboutCard.styled"

const STAGES = ["open", "earn", "exit"] as const

export const MultiplyAboutCard: FC = () => {
  const { t } = useTranslation(["strategies", "common"])

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {t("about.title", { suffix: t("multiply.name") })}
        </CardTitle>
      </CardHeader>
      <CardBody>
        <Stack gap="l">
          <Text fs="p5" color={getToken("text.medium")}>
            {t("multiply.about.intro")}
          </Text>
          <Stack
            as="ol"
            role="list"
            gap="xl"
            m={0}
            p={0}
            sx={{ listStyle: "none" }}
            aria-label={t("multiply.about.steps")}
          >
            {STAGES.map((stage, index) => (
              <SAboutStep key={stage} as="li" gap="m">
                {/* the Stepper's "todo" circle from @galacticcouncil/ui */}
                <Flex
                  aria-hidden="true"
                  align="center"
                  justify="center"
                  flexShrink={0}
                  size="xl"
                  borderWidth={1}
                  borderStyle="solid"
                  borderColor={getToken("buttons.primary.medium.rest")}
                  borderRadius="full"
                >
                  <Text as="span" font="primary" fs="p5" fw={500}>
                    {index + 1}
                  </Text>
                </Flex>
                <Stack flex={1} minWidth={0} gap="s">
                  <Text as="h3" fs="p2" font="primary" fw={500}>
                    {t(`multiply.about.${stage}.label`)}
                  </Text>
                  <Text fs="p5" color={getToken("text.medium")}>
                    {t(`multiply.about.${stage}.description`)}
                  </Text>
                  <Text fs="p5" color={getToken("text.medium")}>
                    {t(`multiply.about.${stage}.note`)}
                  </Text>
                </Stack>
              </SAboutStep>
            ))}
          </Stack>
          <Separator />
          <Text fs="p6" color={getToken("text.low")}>
            {t("multiply.about.risk")}
          </Text>
          <Collapsible
            label={t("multiply.about.details")}
            actionLabel={t("common:readMore")}
            actionLabelWhenOpen={t("common:showLess")}
          >
            <Markdown id="multiply" muted size="small" />
          </Collapsible>
        </Stack>
      </CardBody>
    </Card>
  )
}
