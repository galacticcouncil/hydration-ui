import {
  MIN_ORDER_NOTIONAL_USD,
  TENTHS_BPS_PER_PERCENT,
} from "@galacticcouncil/hyperliquid/config"
import { useApproveBuilderFee } from "@galacticcouncil/hyperliquid/hooks"
import {
  Alert,
  Button,
  Flex,
  LoadingButton,
  Stack,
  Text,
  Tooltip,
} from "@galacticcouncil/ui/components"
import {
  isEthereumSigner,
  useWallet,
  useWeb3ConnectModal,
  WalletMode,
} from "@galacticcouncil/web3-connect"
import { FC, useState } from "react"
import { useTranslation } from "react-i18next"

import { HYPERLIQUID } from "@/config/hyperliquid"
import {
  DepositTab,
  PerpsDeposit,
} from "@/modules/perps/components/PerpsDeposit"
import { TicketCta } from "@/modules/perps/utils/ticketCta"
import { useToasts } from "@/states/toasts"

type Props = {
  cta: TicketCta
  isBuy: boolean
  isSpot: boolean
  coin: string
  isPending: boolean
  onPlace: () => void
}

const DISABLED_STEPS: ReadonlyArray<TicketCta> = [
  "loading",
  "enterPrice",
  "enterSize",
  "minimum",
  "insufficientMargin",
  "invalidTpsl",
]

export const PerpsOrderTicketCta: FC<Props> = ({
  cta,
  isBuy,
  isSpot,
  coin,
  isPending,
  onPlace,
}) => {
  const { t } = useTranslation(["perps", "common"])
  const wallet = useWallet()
  const { toggle } = useWeb3ConnectModal()
  const { pending, edit } = useToasts()
  const [fundsTab, setFundsTab] = useState<DepositTab | null>(null)

  const approve = useApproveBuilderFee({
    isTestnet: HYPERLIQUID.isTestnet,
    builder: HYPERLIQUID.builder,
    maxFeeTenthsBps: HYPERLIQUID.maxFee,
  })

  const enableTrading = () => {
    const signer = wallet?.signer
    if (!isEthereumSigner(signer)) return

    const id = pending({ title: t("toast.enableTrading.pending") })
    approve.mutate(
      { address: signer.address, provider: signer.provider },
      {
        onSuccess: () =>
          edit(id, {
            variant: "success",
            title: t("toast.enableTrading.success"),
          }),
        onError: (error) =>
          edit(id, {
            variant: "error",
            title: t("toast.enableTrading.error", { error: error.message }),
          }),
      },
    )
  }

  const getPlaceLabel = () => {
    if (isSpot) {
      return t(isBuy ? "ticket.cta.placeBuy" : "ticket.cta.placeSell", {
        coin,
      })
    }
    return t(isBuy ? "ticket.cta.placeLong" : "ticket.cta.placeShort", {
      coin,
    })
  }

  const getLabel = () => {
    switch (cta) {
      case "connectWallet":
        return t("ticket.cta.connectWallet")
      case "evmRequired":
        // Rendered as its own block below.
        return null
      case "loading":
        return t("ticket.cta.loading")
      case "enableTrading":
        return t("ticket.cta.enableTrading")
      case "deposit":
        return t("ticket.cta.deposit")
      case "transfer":
        return t(
          isSpot ? "ticket.cta.transferToSpot" : "ticket.cta.transferToPerp",
        )
      case "enterPrice":
        return t("ticket.cta.enterPrice")
      case "enterSize":
        return t("ticket.cta.enterSize")
      case "minimum":
        return t("ticket.cta.minimum", { value: MIN_ORDER_NOTIONAL_USD })
      case "insufficientMargin":
        // Spot has no margin: the order is over what the account holds.
        return t(
          isSpot
            ? "ticket.cta.insufficientBalance"
            : "ticket.cta.insufficientMargin",
        )
      case "invalidTpsl":
        return t("ticket.cta.invalidTpsl")
      case "place":
        return getPlaceLabel()
    }
  }

  const onClick = () => {
    switch (cta) {
      case "connectWallet":
        return toggle(WalletMode.EVM)
      case "enableTrading":
        return enableTrading()
      case "deposit":
        return setFundsTab("hydration")
      case "transfer":
        return setFundsTab("transfer")
      case "place":
        return onPlace()
      default:
        // The remaining steps render a disabled button.
        return
    }
  }

  if (cta === "evmRequired") {
    return (
      <Button
        size="large"
        variant="secondary"
        width="100%"
        onClick={() => toggle(WalletMode.EVM)}
      >
        <Text fs="p3">{t("common:connectWallet.evm")}</Text>
      </Button>
    )
  }

  const isBusy =
    cta === "loading" ||
    (cta === "enableTrading" && approve.isPending) ||
    (cta === "place" && isPending)

  return (
    <Stack gap="m">
      {cta === "deposit" && (
        <Alert variant="warning" description={t("ticket.cta.deposit.alert")} />
      )}
      {cta === "transfer" && (
        <Alert
          variant="info"
          description={t(
            isSpot
              ? "ticket.cta.transferToSpot.alert"
              : "ticket.cta.transferToPerp.alert",
          )}
        />
      )}
      <Flex align="center" gap="s">
        <LoadingButton
          variant="primary"
          size="large"
          flex={1}
          isLoading={isBusy}
          disabled={DISABLED_STEPS.includes(cta) || isBusy}
          onClick={onClick}
        >
          {getLabel()}
        </LoadingButton>
        {cta === "enableTrading" && (
          <Tooltip
            text={t("ticket.cta.enableTrading.tooltip", {
              fee: HYPERLIQUID.fee / TENTHS_BPS_PER_PERCENT,
              max: HYPERLIQUID.maxFee / TENTHS_BPS_PER_PERCENT,
            })}
          />
        )}
      </Flex>
      <PerpsDeposit
        open={fundsTab !== null}
        onOpenChange={(open) => !open && setFundsTab(null)}
        initialTab={fundsTab ?? undefined}
        initialToPerp={!isSpot}
      />
    </Stack>
  )
}
