import {
  AssetInput,
  DropdownMenuContent,
  DropdownMenuItem,
  Flex,
  Input,
  MenuItemLabel,
  MenuSelectionItem,
  Slider,
  Stack,
} from "@galacticcouncil/ui/components"
import { pxToRem } from "@galacticcouncil/ui/utils"
import { FC } from "react"
import { useFormContext } from "react-hook-form"
import { useTranslation } from "react-i18next"

import { PerpsCoinLogo } from "@/modules/perps/components/PerpsCoinLogo"
import { PerpsOrderFormValues } from "@/modules/perps/components/PerpsOrderTicket.form"
import {
  formatSizeInput,
  percentFromSize,
  sizeFromPercent,
  SizeUnit,
  toBaseSize,
} from "@/modules/perps/components/PerpsOrderTicket.utils"

type Props = {
  baseCoin: string
  quoteCoin: string
  isSpot: boolean
  /** The price sizes convert at: the limit price, or the mark. */
  price: number
  /** Most the order can be, in base units. */
  maxSize: number
  szDecimals: number
  /** What the order can spend, shown above the input. */
  available: { value: number; symbol: string } | null
}

export const PerpsOrderTicketSize: FC<Props> = ({
  baseCoin,
  quoteCoin,
  isSpot,
  price,
  maxSize,
  szDecimals,
  available,
}) => {
  const { t } = useTranslation(["perps", "common"])
  const { watch, setValue } = useFormContext<PerpsOrderFormValues>()
  const [size, sizeUnit, sizePercent] = watch([
    "size",
    "sizeUnit",
    "sizePercent",
  ])

  const isBase = sizeUnit === "base"
  const baseSize = toBaseSize(size, sizeUnit, price)
  const canSize = price > 0 && maxSize > 0

  const onSizeChange = (value: string) => {
    setValue("size", value)
    setValue(
      "sizePercent",
      percentFromSize(toBaseSize(value, sizeUnit, price), maxSize),
    )
  }

  const onPercentChange = (percent: number) => {
    const next = Math.min(100, Math.max(0, Math.round(percent) || 0))
    setValue("sizePercent", next)
    setValue(
      "size",
      sizeFromPercent(next, maxSize, sizeUnit, price, szDecimals),
    )
  }

  const onUnitChange = (next: SizeUnit) => {
    if (next === sizeUnit) return
    setValue("sizeUnit", next)
    setValue("size", formatSizeInput(baseSize, next, price, szDecimals))
  }

  const unitLogo = (unit: SizeUnit, size?: "small") => (
    <PerpsCoinLogo
      coin={unit === "base" ? baseCoin : quoteCoin}
      isSpot={unit === "base" && isSpot}
      size={size}
    />
  )

  const unitMenu = (
    <DropdownMenuContent
      align="start"
      size="small"
      sx={{ minWidth: "var(--radix-dropdown-menu-trigger-width)" }}
    >
      {(["base", "quote"] as const).map((unit) => (
        <DropdownMenuItem
          key={unit}
          asChild
          onSelect={() => onUnitChange(unit)}
        >
          <MenuSelectionItem>
            <MenuItemLabel>
              {unitLogo(unit, "small")}
              {unit === "base" ? baseCoin : quoteCoin}
            </MenuItemLabel>
          </MenuSelectionItem>
        </DropdownMenuItem>
      ))}
    </DropdownMenuContent>
  )

  return (
    <Stack gap="s">
      <AssetInput
        label={t("ticket.size")}
        asset={{
          symbol: isBase ? baseCoin : quoteCoin,
          icon: unitLogo(sizeUnit),
        }}
        // Switching converts at the price, so it waits for one.
        assetMenu={price > 0 ? unitMenu : undefined}
        value={size}
        onChange={onSizeChange}
        displayValue={
          baseSize > 0 &&
          `${t("common:approx.short")} ${t("common:currency", {
            value: isBase ? baseSize * price : baseSize,
            symbol: isBase ? quoteCoin : baseCoin,
          })}`
        }
        balance={
          available
            ? {
                label: t("ticket.available"),
                value: t("common:currency", available),
                onMax: canSize ? () => onPercentChange(100) : null,
              }
            : undefined
        }
      />
      <Flex gap="m" align="center">
        <Flex direction="column" flex={1} minWidth={0}>
          <Slider
            value={sizePercent}
            min={0}
            max={100}
            step={1}
            disabled={!canSize}
            marks={[]}
            onChange={onPercentChange}
          />
        </Flex>
        <Input
          aria-label={t("ticket.sizePercent")}
          customSize="small"
          width={pxToRem(80)}
          inputMode="numeric"
          unit="%"
          disabled={!canSize}
          value={String(sizePercent)}
          onChange={(e) => onPercentChange(Number(e.target.value))}
        />
      </Flex>
    </Stack>
  )
}
