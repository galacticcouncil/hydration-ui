import Big, { BigSource } from "big.js"
import {
  differenceInSeconds,
  Duration,
  format as formatDateFns,
  FormatDistanceToken,
  formatDuration,
  intervalToDuration,
  isBefore,
  toDate,
} from "date-fns"
import {
  HumanizeDuration,
  HumanizeDurationLanguage,
  UnitName,
} from "humanize-duration-ts"
import { isDate, isNullish, isNumber, isString } from "remeda"

import { isValidBigSource } from "./big"

export type FormatValue =
  | number
  | bigint
  | string
  | Big
  | Date
  | null
  | undefined

const DEFAULT_LOCALE = "en-US"
const NB_SPACE = String.fromCharCode(160) // non-breaking space
const NA_VALUE = "N/A"
const MIN_PERCENTAGE_THRESHOLD = Big(0.01)
const SUBSCRIPT_DIGITS = "₀₁₂₃₄₅₆₇₈₉"
const SUBSCRIPT_MIN_ZEROS = 4
const SUBSCRIPT_SIGNIFICANT_DIGITS = 4

const formatDistanceLocale: Record<FormatDistanceToken, string> = {
  xSeconds: "{{count}}s",
  xMinutes: "{{count}}m",
  xHours: "{{count}}h",
  xDays: "{{count}}d",
  xMonths: "{{count}}mo",
  xYears: "{{count}}y",
  lessThanXSeconds: "less than {{count}}s",
  halfAMinute: "half a minute",
  lessThanXMinutes: "less than {{count}}m",
  aboutXHours: "about {{count}}h",
  aboutXWeeks: "about {{count}}w",
  xWeeks: "{{count}}w",
  aboutXMonths: "about {{count}}mo",
  aboutXYears: "about {{count}}y",
  overXYears: "over {{count}}y",
  almostXYears: "almost {{count}}y",
}

const shortEnLocale = {
  formatDistance: (token: FormatDistanceToken, count: number) => {
    return formatDistanceLocale[token].replace("{{count}}", count.toString())
  },
}

const formatNumberParts = (part: Intl.NumberFormatPart) => {
  if (part.type === "group") {
    return NB_SPACE
  }
  return part.value
}

const bigSourceToNumber = (value: BigSource): number => {
  if (value instanceof Big) {
    return value.toNumber()
  }
  return isNumber(value) ? value : Number(value)
}

const isValidDateValue = (
  value: FormatValue,
): value is Date | string | number => {
  return isDate(value) || isString(value) || isNumber(value)
}

const formatFractionDigits = (
  value: number | bigint,
  maximumFractionDigits: number,
  parts: Intl.NumberFormatPart[],
  decimalSeparator: string,
) => {
  const minValue = Math.pow(10, -maximumFractionDigits)

  if (value < minValue) {
    const newParts = parts.filter(({ type }) => type !== "fraction")

    newParts.unshift({
      type: "literal",
      value: "<",
    })

    // Splice the threshold fraction in right after the integer part - trailing
    // parts (a currency symbol appended by formatCurrency) must stay last.
    const integerIndex = newParts.findLastIndex(
      ({ type }) => type === "integer",
    )
    const decimalIndex = newParts.findIndex(({ type }) => type === "decimal")
    const fraction: Intl.NumberFormatPart = {
      type: "fraction",
      value: minValue.toString().split(".")[1] ?? "",
    }

    if (decimalIndex !== -1) {
      newParts.splice(decimalIndex + 1, 0, fraction)
    } else {
      newParts.splice(
        integerIndex + 1,
        0,
        { type: "decimal", value: decimalSeparator },
        fraction,
      )
    }

    return newParts.map(formatNumberParts).join("")
  }

  return parts.map(formatNumberParts).join("")
}

/**
 * Collapses the leading fraction zeros of a tiny value into a subscript holding
 * their total count: 0.000001234 → 0.0₅1234. Returns undefined when the value
 * has fewer than SUBSCRIPT_MIN_ZEROS leading zeros, so callers fall back to
 * the regular formatting.
 */
const formatSubscriptParts = (
  value: number,
  parts: Intl.NumberFormatPart[],
  decimalSeparator: string,
): Intl.NumberFormatPart[] | undefined => {
  const abs = Math.abs(value)

  if (abs === 0 || abs >= Math.pow(10, -SUBSCRIPT_MIN_ZEROS)) {
    return undefined
  }

  const [digits = "", exponent] = abs
    .toExponential(SUBSCRIPT_SIGNIFICANT_DIGITS - 1)
    .split("e-")
  const zeros = Number(exponent) - 1

  // rounding can carry the value up to the cutoff (0.000099999 → 0.0001)
  if (zeros < SUBSCRIPT_MIN_ZEROS) {
    return undefined
  }

  const zerosSubscript = Array.from(
    String(zeros),
    (digit) => SUBSCRIPT_DIGITS[Number(digit)],
  ).join("")
  const significant = digits.replace(".", "").replace(/0+$/, "")

  return parts
    .filter(({ type }) => type !== "decimal" && type !== "fraction")
    .map((part) =>
      part.type === "integer"
        ? {
            ...part,
            value: `0${decimalSeparator}0${zerosSubscript}${significant}`,
          }
        : part,
    )
}

export const getMaxSignificantDigits = (
  value: number | bigint | string | Big,
  options: Intl.NumberFormatOptions,
) => {
  if (options.notation === "compact") {
    return 2
  }

  const numberBig =
    value instanceof Big
      ? value
      : Big(typeof value === "bigint" ? value.toString() : value)

  if (numberBig.lte(1)) {
    return 4
  }

  const intPartLen = Math.ceil(Math.log10(Number(value) + 1))

  return Math.min(
    21,
    (numberBig.gt(99999.9999) ? 0 : numberBig.gt(999.9999) ? 2 : 4) +
      intPartLen,
  )
}

export const formatNumber = (
  value: FormatValue,
  lng = DEFAULT_LOCALE,
  options: Record<string, unknown> = {},
) => {
  if (!isValidBigSource(value)) {
    return NA_VALUE
  }

  const numericValue = bigSourceToNumber(value)
  const {
    threshold,
    thresholdMaximumFractionDigits,
    subscript,
    ...intlOptions
  } = options
  const maxFractionDigits = intlOptions.maximumFractionDigits

  const parts = new Intl.NumberFormat(lng, {
    // A max of 0 fraction digits counts as set.
    maximumSignificantDigits:
      intlOptions.maximumSignificantDigits || !isNullish(maxFractionDigits)
        ? undefined
        : getMaxSignificantDigits(value, intlOptions),
    ...intlOptions,
  }).formatToParts(numericValue)

  if (subscript === true) {
    const subscriptParts = formatSubscriptParts(
      numericValue,
      parts,
      getDecimalSeparator(lng),
    )

    if (subscriptParts) {
      return subscriptParts.map(formatNumberParts).join("")
    }
  }

  if (
    threshold === true &&
    thresholdMaximumFractionDigits !== undefined &&
    thresholdMaximumFractionDigits !== null &&
    numericValue > 0
  ) {
    return formatFractionDigits(
      numericValue,
      Number(thresholdMaximumFractionDigits),
      parts,
      getDecimalSeparator(lng),
    )
  }

  return parts.map(formatNumberParts).join("")
}

export const formatPercent = (
  value: FormatValue,
  lng = DEFAULT_LOCALE,
  options: Record<string, unknown> = {},
) => {
  if (!isValidBigSource(value)) {
    return NA_VALUE
  }

  const { threshold = true, ...intlOptions } = options

  const percentage = Big(value)
  const isBelowMin = percentage.gt(0) && percentage.lt(MIN_PERCENTAGE_THRESHOLD)
  const isBelowThreshold = threshold !== false && isBelowMin

  const percentageAdjusted = isBelowThreshold
    ? MIN_PERCENTAGE_THRESHOLD.div(100)
    : percentage.div(100)

  const formattedValue = Intl.NumberFormat(lng, {
    style: "percent",
    maximumFractionDigits: 2,
    ...(isBelowMin && !isBelowThreshold && { maximumSignificantDigits: 1 }),
    ...intlOptions,
  })
    .formatToParts(percentageAdjusted.toNumber())
    .map(formatNumberParts)
    .join("")

  const prefix = isBelowThreshold ? "<" : ""

  return `${prefix}${formattedValue}`
}

export const formatCurrency = (
  value: FormatValue,
  lng = DEFAULT_LOCALE,
  options: Record<string, unknown> = {},
) => {
  if (!isValidBigSource(value)) {
    return NA_VALUE
  }

  const numericValue = bigSourceToNumber(value)

  const maxFractionDigits =
    options.symbol || options.maximumFractionDigits === null
      ? options.maximumFractionDigits
      : (options.maximumFractionDigits ?? MAX_USD_FRACTION_DIGITS)

  let parts = Intl.NumberFormat(lng, {
    style: "currency",
    currency: "USD",
    maximumSignificantDigits:
      options.maximumSignificantDigits || !isNullish(maxFractionDigits)
        ? undefined
        : getMaxSignificantDigits(value, options),
    ...options,
  }).formatToParts(numericValue)

  if (options.symbol) {
    parts = [
      ...parts.filter(({ type }) => type !== "currency"),
      { type: "literal", value: NB_SPACE },
      { type: "currency", value: options.symbol } as Intl.NumberFormatPart,
    ]
  }

  if (options.subscript === true) {
    const subscriptParts = formatSubscriptParts(
      numericValue,
      parts,
      getDecimalSeparator(lng),
    )

    if (subscriptParts) {
      return subscriptParts.map(formatNumberParts).join("")
    }
  }

  if (maxFractionDigits && numericValue > 0) {
    return formatFractionDigits(
      numericValue,
      Number(maxFractionDigits),
      parts,
      getDecimalSeparator(lng),
    )
  }

  return parts.map(formatNumberParts).join("")
}

const FORMAT_ASSET_AMOUNT_REGEXP =
  /^(?<integer>[^.,]*)(?<separator>[.,])(?<decimals>.*)$/

export const getDecimalSeparator = (lng: string): string => {
  const parts = new Intl.NumberFormat(lng).formatToParts(1.1)
  const decimalPart = parts.find(({ type }) => type === "decimal")
  return decimalPart?.value || "."
}

export const formatAssetAmount = (
  amount: string,
  maxDecimals: number,
): string => {
  if (!amount || !maxDecimals) {
    return amount
  }

  const match = amount.match(FORMAT_ASSET_AMOUNT_REGEXP)

  if (!match || !match.groups) {
    return amount
  }

  const { integer, separator, decimals } = match.groups

  const validDecimals = decimals.slice(0, maxDecimals)
  const trimmedDecimals = validDecimals.replace(/0+$/, "")

  return trimmedDecimals ? `${integer}${separator}${trimmedDecimals}` : integer
}

export const MAX_USD_FRACTION_DIGITS = 2

const langService = new HumanizeDurationLanguage()
langService.addLanguage("shortEn", {
  y: () => "y",
  mo: () => "mo",
  w: () => "w",
  d: () => "d",
  h: () => "h",
  m: () => "m",
  s: () => "s",
  ms: () => "ms",
  decimal: "2",
})

export const formatDate = (
  value: FormatValue,
  options: Record<string, unknown> = {},
) => {
  if (!isValidDateValue(value)) return ""
  const date = toDate(value)

  try {
    const fmt =
      typeof options.format === "string" ? options.format : "yyyy-MM-dd"
    return formatDateFns(date, fmt)
  } catch (error) {
    console.error(error)
  }

  return ""
}

export const formatRelativeTime = (
  value: FormatValue,
  options: Record<string, unknown> = {},
) => {
  const targetDate =
    options.targetDate instanceof Date ? options.targetDate : new Date()

  if (!isValidDateValue(value)) return ""
  const date = toDate(value)

  const isPast = isBefore(date, targetDate)
  const duration = intervalToDuration({
    start: isPast ? date : targetDate,
    end: isPast ? targetDate : date,
  })

  const diffInSec = Math.abs(differenceInSeconds(date, targetDate))

  if (diffInSec < 1) {
    return "Now"
  }

  const format: (keyof Duration)[] = (() => {
    switch (true) {
      case diffInSec < 60:
        return ["seconds"]
      case options.seconds === true && diffInSec < 5 * 60:
        return ["minutes", "seconds"]
      case diffInSec < 24 * 60 * 60:
        return ["hours", "minutes"]
      case !!duration.years:
        return ["years"]
      case !!duration.months:
        return ["months"]
      default:
        return ["days"]
    }
  })()

  const formatted = formatDuration(duration, {
    format,
    locale: options?.format === "short" ? shortEnLocale : undefined,
  })

  return isPast ? `${formatted} ago` : `In ${formatted}`
}

export const formatInterval = (
  value: FormatValue,
  options: Record<string, unknown> = {},
) => {
  if (typeof value !== "number") {
    return ""
  }

  const isShort = options.format === "short"

  const defaultLargest = 2
  const largest = (() => {
    const value = options.largest
    if (isNumber(value) && Number.isFinite(value)) {
      return value
    }
    if (isString(value) && value.trim() !== "") {
      const parsed = Number(value)
      return Number.isFinite(parsed) ? parsed : defaultLargest
    }
    return defaultLargest
  })()

  return new HumanizeDuration(langService).humanize(value, {
    round: true,
    largest,
    ...(isString(options.unit) ? { units: [options.unit as UnitName] } : {}),
    ...(isShort && { language: "shortEn", conjunction: " ", spacer: "" }),
  })
}
