import { standardSchemaResolver } from "@hookform/resolvers/standard-schema"
import { useEffect, useRef } from "react"
import { useForm } from "react-hook-form"
import { z } from "zod/v4"

const schema = z.object({
  orderType: z.enum(["market", "limit"]),
  limitPrice: z.string(),
  /** In `sizeUnit`: the base coin, or USDC. */
  size: z.string(),
  sizeUnit: z.enum(["base", "quote"]),
  /** Slider position, kept apart from `size` so dragging doesn't fight flooring. */
  sizePercent: z.number(),
  reduceOnly: z.boolean(),
  /** Attach a take profit and stop loss to the order. */
  tpslEnabled: z.boolean(),
  /** Trigger prices in USDC; either may be empty. */
  tp: z.string(),
  sl: z.string(),
})

export type PerpsOrderFormValues = z.infer<typeof schema>

export type PerpsOrderType = PerpsOrderFormValues["orderType"]

const defaultValues: PerpsOrderFormValues = {
  orderType: "market",
  limitPrice: "",
  size: "",
  sizeUnit: "base",
  sizePercent: 0,
  reduceOnly: false,
  tpslEnabled: false,
  tp: "",
  sl: "",
}

/**
 * Owned by the page rather than the ticket: below xl the ticket lives in a
 * drawer that unmounts it, and the order type and limit price should outlast
 * that. A new market starts a new order; side and order type carry over.
 */
export const usePerpsOrderForm = (symbol: string) => {
  const form = useForm<PerpsOrderFormValues>({
    defaultValues,
    resolver: standardSchemaResolver(schema),
  })
  const { setValue } = form

  const prevSymbol = useRef(symbol)
  useEffect(() => {
    if (prevSymbol.current === symbol) return
    prevSymbol.current = symbol
    setValue("size", "")
    setValue("sizePercent", 0)
    setValue("limitPrice", "")
    setValue("reduceOnly", false)
    setValue("tp", "")
    setValue("sl", "")
  }, [symbol, setValue])

  return form
}

export type PerpsOrderForm = ReturnType<typeof usePerpsOrderForm>
