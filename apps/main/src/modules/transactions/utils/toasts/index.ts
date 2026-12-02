import { NeckworkClient } from "@galacticcouncil/indexer/neckwork"
import { CallType } from "@galacticcouncil/xc-core"
import { XcIntentsClient } from "@galacticcouncil/xc-intents"
import { QueryClient } from "@tanstack/react-query"
import { differenceInMinutes } from "date-fns"
import { PublicClient } from "viem"

import {
  processors,
  ToastProcessorFn,
} from "@/modules/transactions/utils/toasts/processors"
import { xcScanHttpClient } from "@/modules/xcm/history/xcScanStore"
import { TransactionToastData } from "@/states/toasts"
import { TransactionType, XcmTag } from "@/states/transactions"

enum ToastProcessorType {
  Evm = "Evm",
  Substrate = "Substrate",
  XcScan = "XcScan",
  Basejump = "Basejump",
  XcSwap = "XcSwap",
  Unknown = "Unknown",
}

const MAX_TOAST_MINUTE_AGE = {
  [ToastProcessorType.Evm]: 60,
  [ToastProcessorType.Substrate]: 60,
  [ToastProcessorType.XcScan]: 60,
  [ToastProcessorType.Basejump]: 60,
  [ToastProcessorType.XcSwap]: 360,
  [ToastProcessorType.Unknown]: 0,
} as const

const REQUIRED_TOAST_META_KEYS: (keyof TransactionToastData["meta"])[] = [
  "type",
  "txHash",
  "ecosystem",
]

const validateToastForProcessing = (
  type: ToastProcessorType,
  toast: TransactionToastData,
): boolean => {
  if (REQUIRED_TOAST_META_KEYS.some((key) => !toast.meta[key])) {
    return false
  }

  const toastAgeInMinutes = differenceInMinutes(
    new Date(),
    new Date(toast.dateCreated),
  )

  return toastAgeInMinutes < MAX_TOAST_MINUTE_AGE[type]
}

const getToastProcessorType = (
  toast: TransactionToastData,
): ToastProcessorType => {
  const { type, ecosystem } = toast.meta

  const tags = type === TransactionType.Xcm ? (toast.meta.tags ?? []) : []

  switch (true) {
    case type === TransactionType.Onchain && ecosystem === CallType.Evm:
      return ToastProcessorType.Evm

    case type === TransactionType.Onchain && ecosystem === CallType.Substrate:
      return ToastProcessorType.Substrate

    case type === TransactionType.Xcm && tags.includes(XcmTag.Basejump):
      return ToastProcessorType.Basejump

    case type === TransactionType.Xcm:
      return ToastProcessorType.XcScan

    // Cross-chain swap toasts persisted before xc-intents have no authPath: they keep
    // their intentscan v1 link and aren't tracked
    case type === TransactionType.XcSwap && !!toast.meta.authPath:
      return ToastProcessorType.XcSwap

    default:
      return ToastProcessorType.Unknown
  }
}

export const createToastProcessorFn = (
  address: string,
  queryClient: QueryClient,
  neckworkClient: NeckworkClient,
  evm: PublicClient,
  xcIntentsClient: XcIntentsClient,
): ToastProcessorFn => {
  const substrateProcessor = processors.substrate(queryClient, neckworkClient)
  const evmProcessor = processors.evm(queryClient, neckworkClient, evm)
  const xcscanProcessor = processors.xcscan(address, xcScanHttpClient)
  const basejumpProcessor = processors.basejump(queryClient)
  const xcSwapProcessor = processors.xcSwap(
    queryClient,
    neckworkClient,
    xcIntentsClient,
  )
  const invalidProcessor = processors.invalid()

  return async (toast) => {
    const type = getToastProcessorType(toast)
    const isValidToast = validateToastForProcessing(type, toast)

    if (!isValidToast) {
      return invalidProcessor(toast)
    }

    switch (type) {
      case ToastProcessorType.Substrate:
        return substrateProcessor(toast)
      case ToastProcessorType.Evm:
        return evmProcessor(toast)
      case ToastProcessorType.XcScan:
        return xcscanProcessor(toast)
      case ToastProcessorType.Basejump:
        return basejumpProcessor(toast)
      case ToastProcessorType.XcSwap:
        return xcSwapProcessor(toast)
      case ToastProcessorType.Unknown:
        return invalidProcessor(toast)
    }
  }
}
