import { standardSchemaResolver } from "@hookform/resolvers/standard-schema"
import { useForm } from "react-hook-form"

import { looperSlippageSchema } from "@/states/looperSettings"

/** @param slippage percent */
export const useMultiplyTradeLimitForm = (slippage: number) =>
  useForm({
    defaultValues: { slippage },
    resolver: standardSchemaResolver(looperSlippageSchema),
    mode: "onChange",
  })
