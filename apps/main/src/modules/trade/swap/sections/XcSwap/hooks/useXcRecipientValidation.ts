import { DESTINATION_ASSETS } from "@galacticcouncil/xc-intents"
import { useQuery } from "@tanstack/react-query"

import { useXcIntentsClient, xcIntentsRecipientQuery } from "@/api/xcIntents"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { XcChain } from "@/modules/trade/swap/sections/XcSwap/types"

/**
 * Checks a NEAR recipient with the router before quoting: wNEAR is paid out
 * only to an account that already exists. Other chains' rejections come back
 * on the estimate as `RecipientRejected`.
 */
export const useXcRecipientValidation = (
  destChain: XcChain | null,
  destAddress: string,
) => {
  const client = useXcIntentsClient()
  const address = destAddress.trim()
  const [debouncedAddress, isAddressSynced] = useDebouncedValue(address)
  const shouldCheck =
    destChain?.platform === "near" && destChain.addressValidator(address)

  const { data, isPending, isError } = useQuery({
    ...xcIntentsRecipientQuery(
      client,
      DESTINATION_ASSETS.NEAR,
      debouncedAddress,
    ),
    enabled: shouldCheck && isAddressSynced,
  })

  if (!shouldCheck) return "notApplicable" as const
  if (!isAddressSynced || isPending) return "checking" as const
  if (isError) return "unavailable" as const
  return data ? ("exists" as const) : ("missing" as const)
}
