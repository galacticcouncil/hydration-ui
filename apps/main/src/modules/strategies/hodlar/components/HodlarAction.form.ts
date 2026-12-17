import { standardSchemaResolver } from "@hookform/resolvers/standard-schema"
import { useForm } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { z } from "zod/v4"

import { scale } from "@/utils/formatting"
import { positive, required } from "@/utils/validators"

const useSchema = (decimals: number) => {
  const { t } = useTranslation("strategies")
  return z.object({
    amount: required
      .pipe(positive)
      .refine((value) => (value.split(".")[1]?.length ?? 0) <= decimals, {
        error: t("hodlar.precision", { decimals }),
      }),
  })
}
type HodlarActionValues = z.infer<ReturnType<typeof useSchema>>

export const useHodlarActionForm = (decimals: number) =>
  useForm<HodlarActionValues>({
    resolver: standardSchemaResolver(useSchema(decimals)),
    mode: "onChange",
    defaultValues: { amount: "" },
  })

export const parseAmount = (amount: string, decimals: number) =>
  /^\d{1,40}(\.\d*)?$/.test(amount) &&
  (amount.split(".")[1]?.length ?? 0) <= decimals
    ? BigInt(scale(amount, decimals))
    : 0n
