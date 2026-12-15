import { BookOpen } from "@galacticcouncil/ui/assets/icons"
import {
  AccountAvatar,
  AccountInput,
  Box,
  Button,
  Flex,
  Icon,
  InputSuggestions,
  InputSuggestionsOption,
  Label,
  Modal,
  ModalHeader,
  Separator,
  SpinnerIcon,
  Text,
  TextMiddleTruncate,
  Tooltip,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import {
  Account,
  AddressBookModal,
  getWalletModeName,
  isWalletModeConnectable,
  sortByLastUsed,
  useAddresses,
  useAddressStore,
  WalletMode,
  Web3ConnectModal,
} from "@galacticcouncil/web3-connect"
import { useEffect, useId, useRef, useState } from "react"
import { useController, useFormContext } from "react-hook-form"
import { useTranslation } from "react-i18next"

import { neckworkClient } from "@/api/neckwork"
import { XcLogo } from "@/modules/trade/swap/sections/XcSwap/components/ChainAssetSelect/XcLogo"
import { useXcRecipientValidation } from "@/modules/trade/swap/sections/XcSwap/hooks/useXcRecipientValidation"
import { normalizeAddressForPlatform } from "@/modules/trade/swap/sections/XcSwap/lib/addressValidatorForPlatform"
import { XcChain } from "@/modules/trade/swap/sections/XcSwap/types"
import { ConnectButton } from "@/modules/xcm/transfer/components/ConnectButton"
import { useRpcProvider } from "@/providers/rpcProvider"
import { XcPlatform } from "@/utils/trade"

// Address mode of each destination: filters saved contacts, and offers a
// wallet connect when the mode has a connectable wallet
const DEST_MODES: Partial<
  Record<XcPlatform, WalletMode.Near | WalletMode.Zcash | WalletMode.Bitcoin>
> = {
  near: WalletMode.Near,
  zec: WalletMode.Zcash,
  btc: WalletMode.Bitcoin,
}

const MAX_SUGGESTIONS = 3

// Structural, so both the Market (XcSwap) and TWAP (XcTwap) forms can use it
type RecipientFormValues = {
  destChain: XcChain | null
  destAddress: string
}

type XcSwapRecipientButtonProps = {
  destChain: XcChain
}

export const XcSwapRecipientButton: React.FC<XcSwapRecipientButtonProps> = ({
  destChain,
}) => {
  const { t } = useTranslation(["common", "trade"])
  const id = useId()
  const { papi } = useRpcProvider()
  const { control, setValue } = useFormContext<RecipientFormValues>()
  const { field, fieldState } = useController({ control, name: "destAddress" })
  const [isContactsOpen, setIsContactsOpen] = useState(false)
  const [isConnectModalOpen, setIsConnectModalOpen] = useState(false)
  const [committedAddress, setCommittedAddress] = useState<string | null>(null)
  const savedCommitRef = useRef<string | null>(null)
  const [connectedAccount, setConnectedAccount] = useState<Account | null>(null)
  const savedAddresses = useAddresses()
  const addAddressToAddressBook = useAddressStore((state) => state.add)
  const touchAddress = useAddressStore((state) => state.touch)

  const destAddress = field.value.trim()
  const nearAccountStatus = useXcRecipientValidation(destChain, field.value)
  const nearAccountMessage =
    nearAccountStatus === "missing"
      ? t("trade:xc.swap.error.nearAccountNotFound")
      : nearAccountStatus === "unavailable"
        ? t("trade:xc.swap.error.nearAccountCheckFailed")
        : null

  const contactMode = DEST_MODES[destChain.platform] ?? null
  const walletMode =
    contactMode && isWalletModeConnectable(contactMode) ? contactMode : null
  const suggestions = sortByLastUsed(
    savedAddresses.filter(
      ({ address, mode }) =>
        (!contactMode || mode === contactMode) &&
        destChain.addressValidator(address),
    ),
  )
    .slice(0, MAX_SUGGESTIONS)
    .map(({ address }) => address)

  useEffect(() => {
    if (
      committedAddress === destAddress &&
      committedAddress !== "" &&
      savedCommitRef.current !== committedAddress &&
      destChain.addressValidator(committedAddress) &&
      (nearAccountStatus === "notApplicable" || nearAccountStatus === "exists")
    ) {
      savedCommitRef.current = committedAddress
      addAddressToAddressBook({
        address: destAddress,
        name: "",
        isCustom: true,
        isGlobal: true,
      })
      touchAddress(destAddress)
    }
  }, [
    addAddressToAddressBook,
    committedAddress,
    destAddress,
    destChain,
    nearAccountStatus,
    touchAddress,
  ])

  // The connected account, while the swap still pays out to it
  const destAccount =
    connectedAccount?.rawAddress === destAddress ? connectedAccount : null
  const selectAddress = (address: string, account: Account | null = null) => {
    const value = normalizeAddressForPlatform(destChain.platform, address)
    document.getElementById(id)?.blur()
    setConnectedAccount(account)
    savedCommitRef.current = null
    setCommittedAddress(value.trim())
    setValue("destAddress", value, {
      shouldValidate: true,
      shouldTouch: true,
    })
    setIsContactsOpen(false)
  }

  return (
    <>
      <Flex py="xl" direction="column" gap="m">
        <Flex justify="space-between" align="center" gap="m">
          <Label
            fw={500}
            fs="p5"
            lh="s"
            color={getToken("text.medium")}
            htmlFor={id}
          >
            {t("trade:xc.swap.field.destAddress")}
          </Label>
          {walletMode && (
            <ConnectButton
              walletProvider={destAccount?.provider}
              address={destAccount?.rawAddress}
              placeholder={t("connectWallet")}
              onClick={() => setIsConnectModalOpen(true)}
            />
          )}
        </Flex>
        <InputSuggestions
          open={suggestions.length > 0 ? undefined : false}
          anchor={(inputProps) => (
            <Flex direction="column" gap="m">
              <AccountInput
                {...inputProps}
                truncateOnBlur
                id={id}
                value={field.value}
                onChange={(address) => {
                  setConnectedAccount(null)
                  savedCommitRef.current = null
                  setCommittedAddress(null)
                  setValue(
                    "destAddress",
                    normalizeAddressForPlatform(destChain.platform, address),
                    { shouldValidate: true },
                  )
                }}
                onBlur={() => {
                  setCommittedAddress(field.value.trim())
                  field.onBlur()
                }}
                ref={field.ref}
                placeholder={t("trade:xc.swap.field.destAddressPlaceholder")}
                isError={!!fieldState.error || nearAccountStatus === "missing"}
                autoComplete="off"
                endAdornment={
                  <>
                    {nearAccountStatus === "checking" && (
                      <Box
                        as="span"
                        role="status"
                        aria-label={t(
                          "trade:xc.swap.field.checkingNearAccount",
                        )}
                        color={getToken("text.medium")}
                      >
                        <SpinnerIcon size="xs" aria-hidden="true" />
                      </Box>
                    )}
                    {walletMode && (
                      <Tooltip
                        text={t("trade:xc.swap.field.myContacts")}
                        size="small"
                        delayDuration={0}
                        side="bottom"
                        alignOffset={0}
                        asChild
                      >
                        <Button
                          icon={BookOpen}
                          variant="ghost"
                          aria-label={t("trade:xc.swap.field.myContacts")}
                          onClick={() => setIsContactsOpen(true)}
                        />
                      </Tooltip>
                    )}
                  </>
                }
              />
              {fieldState.error && (
                <Text fs="p5" color={getToken("accents.danger.secondary")}>
                  {fieldState.error.message}
                </Text>
              )}
              {!fieldState.error && nearAccountMessage && (
                <Text fs="p5" color={getToken("accents.danger.secondary")}>
                  {nearAccountMessage}
                </Text>
              )}
            </Flex>
          )}
        >
          {suggestions.map((address) => {
            const contact = savedAddresses.find(
              (entry) => entry.address === address,
            )

            return (
              <InputSuggestionsOption
                key={address}
                onSelect={() => selectAddress(address)}
              >
                <AccountAvatar address={address} size={32} />
                <Flex direction="column" flex={1} minWidth={0}>
                  {contact?.name && (
                    <Flex gap="s" align="center">
                      <XcLogo
                        src={destChain.logo}
                        size="extra-small"
                        alt={destChain.name}
                      />
                      <Text fs="p4" fw={500}>
                        {contact.name}
                      </Text>
                    </Flex>
                  )}
                  <TextMiddleTruncate fs="p5" color={getToken("text.medium")}>
                    {address}
                  </TextMiddleTruncate>
                </Flex>
              </InputSuggestionsOption>
            )
          })}
          <Separator my="s" />
          <InputSuggestionsOption
            sx={{
              gap: "base",
              paddingBlock: "m",
              color: getToken("text.medium"),
            }}
            onSelect={() => setIsContactsOpen(true)}
          >
            <Icon component={BookOpen} size="m" aria-hidden="true" />
            <Text fs="p4">{t("trade:xc.swap.field.allContacts")}</Text>
          </InputSuggestionsOption>
        </InputSuggestions>
      </Flex>
      {/* Not gated on walletMode: "All contacts" is offered for every destination */}
      <Modal
        variant="popup"
        open={isContactsOpen}
        onOpenChange={setIsContactsOpen}
      >
        <AddressBookModal
          header={
            <ModalHeader
              title={
                contactMode
                  ? t("trade:xc.swap.field.modeContacts", {
                      mode: getWalletModeName(contactMode),
                    })
                  : t("trade:xc.swap.field.myContacts")
              }
              align="center"
            />
          }
          whitelist={contactMode ? [contactMode] : undefined}
          onSelect={(address) => selectAddress(address.address)}
        />
      </Modal>
      {walletMode && (
        // Controlled: the account fills the destination and never
        // becomes the app's active account
        <Web3ConnectModal
          neckwork={neckworkClient}
          papi={papi}
          open={isConnectModalOpen}
          mode={walletMode}
          meta={{
            title: t("connectWallet.modal.title", { chain: destChain.name }),
            description: t("connectWallet.modal.description", {
              chain: destChain.name,
            }),
          }}
          onOpenChange={setIsConnectModalOpen}
          onAccountSelect={(account) => {
            setIsConnectModalOpen(false)
            selectAddress(account.rawAddress, account)
          }}
        />
      )}
    </>
  )
}
