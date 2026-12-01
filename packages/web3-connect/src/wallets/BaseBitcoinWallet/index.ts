import { BtcAddr, shortenAccountAddress } from "@galacticcouncil/utils"
import {
  getWallets,
  type Wallet as StandardWallet,
} from "@mysten/wallet-standard"
import { isObjectType } from "remeda"

import { WalletProviderType } from "@/config/providers"
import { DummySigner, Wallet, WalletAccount } from "@/types/wallet"
import {
  BaseWalletError,
  getWalletErrorMessage,
  NotInstalledError,
  UserRejectedError,
} from "@/utils/errors"

// Wallets decline a request with EIP-1193's code
const USER_REJECTED_CODE = 4001

const isRejection = (err: unknown) =>
  isObjectType(err) && "code" in err && err.code === USER_REJECTED_CODE

/**
 * A Bitcoin wallet, connected only to read a payout address: it never signs,
 * so its signer is a dummy.
 *
 * Subclasses read the wallet's addresses; only mainnet ones are kept, which
 * drops testnet and Enkrypt's litecoin addresses.
 */
export abstract class BaseBitcoinWallet implements Wallet {
  provider = "" as WalletProviderType
  accessor = ""
  title = ""
  installUrl = ""
  logo = ""

  _enabled = false
  _signer: DummySigner | undefined
  _accounts: WalletAccount[] = []

  abstract get installed(): boolean

  /**
   * The wallet's addresses, payment address first. `approve` false must never
   * open the wallet, and returns none when the site is not approved.
   */
  protected abstract readAddresses(approve: boolean): Promise<string[]>

  get enabled() {
    return this._enabled
  }

  get extension() {
    return undefined
  }

  get signer() {
    return this._signer
  }

  transformError = (err: unknown): Error => {
    if (err instanceof BaseWalletError) return err
    if (isRejection(err)) return new UserRejectedError(this)

    return new BaseWalletError(
      this,
      getWalletErrorMessage(err) || `${this.title} could not be connected.`,
    )
  }

  enable = () => this.connect(true)

  restore = () => this.connect(false)

  private connect = async (approve: boolean) => {
    if (!this.installed) throw new NotInstalledError(this)

    try {
      const addresses = (await this.readAddresses(approve)).filter(
        BtcAddr.isValid,
      )
      if (!addresses.length) {
        if (!approve) throw new UserRejectedError(this)
        throw new BaseWalletError(
          this,
          `${this.title} has no Bitcoin mainnet address.`,
        )
      }

      this._signer = {}
      this._enabled = true
      this._accounts = [...new Set(addresses)].map((address) => ({
        address,
        name: shortenAccountAddress(address),
        provider: this.provider,
      }))
    } catch (err: unknown) {
      throw this.transformError(err)
    }
  }

  getAccounts = async () => this._accounts

  // The address is read once, when the recipient is picked
  subscribeAccounts = () => () => {}

  disconnect = () => {
    this._enabled = false
    this._signer = undefined
    this._accounts = []
  }
}

// Exodus bitcoin-wallet-standard `bitcoin:connect`
type BitcoinConnectFeature = {
  connect: (input: {
    purposes: Array<"payment" | "ordinals">
  }) => Promise<{ accounts: ReadonlyArray<{ address: string }> }>
}

/**
 * A wallet registered through Wallet Standard with `bitcoin:connect`, found
 * by its registered name (`accessor`).
 */
export class BaseBitcoinStandardWallet extends BaseBitcoinWallet {
  get rawExtension(): StandardWallet | undefined {
    return getWallets()
      .get()
      .find(
        (wallet) =>
          wallet.name === this.accessor && "bitcoin:connect" in wallet.features,
      )
  }

  get installed() {
    return !!this.rawExtension
  }

  protected async readAddresses(approve: boolean) {
    const wallet = this.rawExtension
    if (!wallet) throw new NotInstalledError(this)

    // Without approval, only accounts the wallet already shares with the site
    if (!approve) return wallet.accounts.map(({ address }) => address)

    const connect = wallet.features["bitcoin:connect"] as BitcoinConnectFeature
    const { accounts } = await connect.connect({ purposes: ["payment"] })
    return accounts.map(({ address }) => address)
  }
}
