import {
  Alert,
  AssetLogo,
  Box,
  Button,
  ModalBody,
  ModalFooter,
  Stack,
} from "@galacticcouncil/ui/components"
import {
  HYDRATION_CHAIN_KEY,
  HYDRATION_PARACHAIN_ID,
  METADATA_CDN_URL,
  USDC_ASSET_ID,
} from "@galacticcouncil/utils"
import {
  isEthereumSigner,
  requestNetworkSwitch,
  useWallet,
} from "@galacticcouncil/web3-connect"
import { FC, ReactNode, useCallback, useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { formatUnits } from "viem"

import { BankCashOutQuote } from "@/modules/onramp/bank/components/BankCashOutQuote"
import { BankWithdrawalSummary } from "@/modules/onramp/bank/components/BankWithdrawalReceipt"
import type {
  RampBuildResponse,
  RampQuoteResponse,
} from "@/modules/onramp/bank/config/schemas"
import {
  type CashOutGasInput,
  GET_WETH_HREF,
  isShortOfWeth,
  readCashOutGasCheck,
} from "@/modules/onramp/bank/utils/cashOutGas"
import { formatUsdcBaseUnits } from "@/modules/onramp/bank/utils/onramp"

type BankCashOutReviewProps = {
  build: Omit<RampBuildResponse, "approveTx" | "redeemTx">
  currency: "usd" | "eur"
  accountLine: string | null
  hasApprove: boolean
  /** The chain the server prepared both transactions for. */
  chainId: number
  /** The call fields the WETH check estimates (never sent from here). */
  gas: CashOutGasInput | null
  /**
   * The fixture service's demonstration (`service.mode === "fixture"`): the
   * review reads nothing from the wallet and its button only opens the status.
   */
  demo: boolean
  /** Sign (the hand-over), or in a demonstration the way on to the status. */
  onSign: () => void
  onLeave: () => void
  notice?: ReactNode
}

const CLOCK_MS = 5_000
const USDC_ICON = `${METADATA_CDN_URL}/v2/polkadot/${HYDRATION_PARACHAIN_ID}/assets/${USDC_ASSET_ID}/icon.svg`

type ActionsProps = {
  chainId: number
  gas: CashOutGasInput | null
  expired: boolean
  onSign: () => void
  onLeave: () => void
}

/**
 * The real review's actions: the wallet's chain, the network switch and Sign.
 * Sign is offered while the wallet is on the prepared chain and validUntil
 * has not passed. The only part of the review that reads the wallet.
 *
 * The WETH check (HBR #158, owner decision 2026-11-30): Hydration refuses a plain
 * EVM transaction whose signer's eth_getBalance (WETH) is below gas x
 * maxFeePerGas, whatever the fee currency. On the prepared chain the review
 * reads that balance and the need (readCashOutGasCheck); when it is short,
 * Sign is replaced by the reason and "Get WETH" (the swap, in a new tab). Only
 * a completed read that is short hides Sign: a pending or failed read leaves
 * Sign as it was (the wallet still decides). Nothing is cached: every read
 * asks the chain again, and a read starts on mount, on the chain change and
 * whenever the page becomes visible or focused again (the return from the
 * swap). The latest read wins.
 */
const SignActions: FC<ActionsProps & { hasApprove: boolean }> = ({
  chainId,
  gas,
  expired,
  onSign,
  onLeave,
  hasApprove,
}) => {
  const { t } = useTranslation(["onramp"])
  const wallet = useWallet()
  const signer = isEthereumSigner(wallet?.signer) ? wallet.signer : null
  const [walletChain, setWalletChain] = useState<number | null>(null)

  const readChain = useCallback(async () => {
    if (!signer) return setWalletChain(null)
    try {
      const id: unknown = await signer.provider.request({
        method: "eth_chainId",
      })
      setWalletChain(typeof id === "string" ? Number(id) : null)
    } catch {
      setWalletChain(null)
    }
  }, [signer])

  useEffect(() => {
    void readChain()
  }, [readChain])

  const onChain = walletChain === chainId
  const needsSwitch = !expired && signer && walletChain !== null && !onChain

  const [wethShort, setWethShort] = useState(false)
  const readSeq = useRef(0)
  const checkWeth = useCallback(async () => {
    const seq = ++readSeq.current
    if (!signer || !gas || !onChain || expired) return setWethShort(false)
    let short = false
    try {
      short = isShortOfWeth(
        await readCashOutGasCheck(
          (args) => signer.provider.request(args as never),
          gas,
        ),
      )
    } catch {
      short = false
    }
    if (seq === readSeq.current) setWethShort(short)
  }, [signer, gas, onChain, expired])

  useEffect(() => {
    void checkWeth()
    const again = () => {
      if (document.visibilityState === "visible") void checkWeth()
    }
    window.addEventListener("focus", again)
    document.addEventListener("visibilitychange", again)
    return () => {
      window.removeEventListener("focus", again)
      document.removeEventListener("visibilitychange", again)
    }
  }, [checkWeth])

  const showWethShort = wethShort && onChain && !expired

  return (
    <>
      {!expired && !needsSwitch && !showWethShort && (
        <Alert
          variant="info"
          displayIcon={false}
          description={t(
            hasApprove
              ? "bank.cashOut.review.twoSignatures"
              : "bank.cashOut.review.oneSignature",
          )}
        />
      )}
      {expired && (
        <Alert
          variant="warning"
          description={t("bank.cashOut.review.expired")}
        />
      )}
      {needsSwitch ? (
        <>
          <Alert
            variant="warning"
            description={t("bank.cashOut.review.wrongNetwork")}
          />
          <Button
            size="large"
            onClick={() =>
              void requestNetworkSwitch(signer.provider, {
                chain: HYDRATION_CHAIN_KEY,
              })
                .catch(() => undefined)
                .then(readChain)
            }
          >
            {t("bank.cashOut.review.switchNetwork")}
          </Button>
        </>
      ) : showWethShort ? (
        <>
          <Alert
            variant="warning"
            description={t("bank.cashOut.review.wethNeeded")}
          />
          <Button
            size="large"
            onClick={() =>
              void window.open(GET_WETH_HREF, "_blank", "noopener,noreferrer")
            }
          >
            {t("bank.cashOut.review.getWeth")}
          </Button>
        </>
      ) : (
        <Button size="large" disabled={expired || !onChain} onClick={onSign}>
          {t("bank.cashOut.review.sign")}
        </Button>
      )}
      <Button variant="tertiary" onClick={onLeave}>
        {t("bank.cashOut.review.leave")}
      </Button>
    </>
  )
}

/**
 * Invariant 1 of the fixture demonstration: these actions use no wallet hook,
 * so the demo review makes no signer or provider request and offers no
 * network switch. Invariant 4: the note says that nothing is signed or sent
 * and no money moves, and the button is not labelled as signing.
 */
const DemoActions: FC<Omit<ActionsProps, "chainId" | "gas">> = ({
  expired,
  onSign,
  onLeave,
}) => {
  const { t } = useTranslation(["onramp"])
  return (
    <>
      <Alert variant="info" description={t("bank.cashOut.review.demoNote")} />
      {expired && (
        <Alert
          variant="warning"
          description={t("bank.cashOut.review.expired")}
        />
      )}
      <Button size="large" disabled={expired} onClick={onSign}>
        {t("bank.cashOut.review.demoContinue")}
      </Button>
      <Button variant="tertiary" onClick={onLeave}>
        {t("bank.cashOut.review.leave")}
      </Button>
    </>
  )
}

/**
 * The binding quote of POST /v1/ramps, its validUntil and the steps the
 * wallet will be asked for. Sign is pressed once (the caller drops the
 * transactions when it hands them over). In a demonstration the same layout
 * shows the demo actions instead of the wallet's.
 */
export const BankCashOutReview: FC<BankCashOutReviewProps> = ({
  build,
  currency,
  accountLine,
  hasApprove,
  chainId,
  gas,
  demo,
  onSign,
  onLeave,
  notice,
}) => {
  const { t } = useTranslation(["onramp"])
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), CLOCK_MS)
    return () => clearInterval(timer)
  }, [])

  const expired = now >= Date.parse(build.validUntil)
  const validUntil = t(
    demo
      ? "bank.cashOut.review.demoValidUntil"
      : "bank.cashOut.review.validUntil",
    { value: new Date(build.validUntil) },
  )

  return (
    <BankCashOutReviewLayout
      pricing={build}
      currency={currency}
      account={accountLine}
      source={t("bank.cashOut.review.source", {
        amount: formatUnits(BigInt(build.hollarBurn), 18),
      })}
      validUntil={validUntil}
      actions={
        <>
          {notice}
          {demo ? (
            <DemoActions expired={expired} onSign={onSign} onLeave={onLeave} />
          ) : (
            <SignActions
              hasApprove={hasApprove}
              chainId={chainId}
              gas={gas}
              expired={expired}
              onSign={onSign}
              onLeave={onLeave}
            />
          )}
        </>
      }
    />
  )
}

type BankCashOutReviewLayoutProps = {
  pricing: Pick<RampQuoteResponse, "quote" | "payoutLimit">
  currency: "usd" | "eur"
  account: string | null
  source: string
  validUntil?: string
  actions: ReactNode
}

export function BankCashOutReviewLayout({
  pricing,
  currency,
  account,
  source,
  validUntil,
  actions,
}: BankCashOutReviewLayoutProps) {
  const { t } = useTranslation(["onramp"])
  const arrival =
    currency === "usd" && !pricing.payoutLimit.refillNeeded
      ? {
          label: t("bank.cashOut.review.arrivalLabel"),
          estimate: t("bank.cashOut.review.arrivalEstimate"),
          note: t("bank.cashOut.review.arrivalNote"),
        }
      : undefined

  return (
    <>
      <ModalBody
        noPadding
        maxHeight={[
          "none",
          "max(10rem, calc(90dvh - var(--modal-top-content-height) - 17rem))",
        ]}
      >
        <Stack aria-label={t("bank.cashOut.review.title")} role="region">
          <Box p="var(--modal-content-padding)">
            <BankWithdrawalSummary
              label={t("bank.cashOut.quote.bridgeCredited")}
              amount={t("bank.cashOut.quote.usdc", {
                amount:
                  formatUsdcBaseUnits(pricing.quote.bridgeCredited) ?? "-",
              })}
              source={source}
              amountIcon={<AssetLogo src={USDC_ICON} alt="" size="small" />}
              arrival={arrival}
            />
          </Box>
          <BankCashOutQuote
            pricing={pricing}
            currency={currency}
            account={account}
            sourceAsset="HOLLAR"
            review={{ validUntil }}
          />
        </Stack>
      </ModalBody>
      <ModalFooter>
        <Stack width="100%" gap="base">
          {actions}
        </Stack>
      </ModalFooter>
    </>
  )
}
