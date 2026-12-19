import { standardSchemaResolver } from "@hookform/resolvers/standard-schema"
import { useForm } from "react-hook-form"

import { looperSlippageSchema } from "@/states/looperSettings"

/** @param slippage the position's own limit, percent */
export const useMultiplyTradeLimitForm = (slippage: number) =>
  useForm({
    defaultValues: { slippage },
    resolver: standardSchemaResolver(looperSlippageSchema),
    mode: "onChange",
  })
