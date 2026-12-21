import { markets } from "@galacticcouncil/money-market/core"
import { bigShift } from "@galacticcouncil/utils"
import { useEvmAddress } from "@galacticcouncil/web3-connect"
import Big from "big.js"
import { useMemo } from "react"

import { AssetType } from "@/api/assets"
import { Balance, useAccountBalancesWithPriceByAssetType } from "@/api/balances"
import { useMarketAccount, useUserAddress } from "@/modules/money-market/hooks"
import { useMyIsolatedPoolsLiquidity } from "@/modules/portfolio/overview/MyLiquidity/MyIsolatedPoolsLiquidity.data"
import { useMyVaultLiquidity } from "@/modules/portfolio/overview/MyLiquidity/MyVaultLiquidity.data"
import { useMyJuicerPositions } from "@/modules/portfolio/overview/MyStrategies/MyStrategies.data"
import { useBilPoolPosition } from "@/modules/strategies/bil/hooks/useBilPoolPosition"
import { useLooperNetValue } from "@/modules/strategies/looper/hooks/useLooperNetValue"
import { useAccountOmnipoolPositionsData } from "@/states/account"

const calculateBalancesTotal = (
  balances: Array<{
    balance: Balance
    meta: { decimals: number }
    price?: string
  }>,
) => {
  if (!balances) return Big(0)

  return balances.reduce((acc, { balance, meta, price }) => {
    const balanceShifted = bigShift(balance.total.toString(), -meta.decimals)
    const displayValue = price ? balanceShifted.times(price).toString() : "0"
    return acc.plus(displayValue)
  }, Big(0))
}

export const useWalletBalancesSectionData = () => {
  const { data: positions, isLoading: isLoadingPositions } =
    useAccountOmnipoolPositionsData()

  const {
    data: isolatedPoolsLiquidity,
    isLoading: isLoadingIsolatedPoolsLiquidity,
  } = useMyIsolatedPoolsLiquidity()

  const { data: vaultLiquidity, isLoading: isLoadingVaultLiquidity } =
    useMyVaultLiquidity()

  const evmAddress = useEvmAddress()
  const user = useUserAddress()
  const mainAccount = useMarketAccount(user, markets.hydration_v3)
  const gigaAccount = useMarketAccount(user, markets.gigahdx_v3)
  const bilPoolPosition = useBilPoolPosition(evmAddress)
  const looper = useLooperNetValue()
  // Juicer withdrawals in flight: the shares sit in the vault's escrow, so no
  // wallet balance holds them until the claim — count them as assets
  const juicer = useMyJuicerPositions()
  const juicerPendingUsd = juicer.data.reduce(
    (sum, position) => sum.plus(position.pendingWithdrawalValue ?? 0),
    Big(0),
  )

  const { data: balancesWithPrice, isSettled: isBalanceSettled } =
    useAccountBalancesWithPriceByAssetType([
      AssetType.STABLESWAP,
      AssetType.TOKEN,
      AssetType.ERC20,
    ])

  const { liquidityTotal, assetsTotal } = useMemo(() => {
    const omnipoolLiquidityTotal = (positions?.all ?? []).reduce(
      (acc, position) => acc.plus(position.data?.currentTotalDisplay ?? 0),
      Big(0),
    )

    const isolatedPoolsLiquidityTotal = isolatedPoolsLiquidity.reduce(
      (acc, asset) => acc.plus(asset.currentTotalDisplay ?? 0),
      Big(0),
    )

    const vaultLiquidityTotal = vaultLiquidity.reduce(
      (acc, vault) => acc.plus(vault.currentTotalDisplay),
      Big(0),
    )

    const tokensTotal = calculateBalancesTotal(
      balancesWithPrice?.tokenBalances ?? [],
    )

    const erc20Total = calculateBalancesTotal(
      balancesWithPrice?.erc20Balances ?? [],
    )

    const stableSwapTotal = calculateBalancesTotal(
      balancesWithPrice?.stableSwapBalances ?? [],
    )

    const assetsTotal = tokensTotal.plus(erc20Total)

    const liquidityTotal = omnipoolLiquidityTotal
      .plus(stableSwapTotal)
      .plus(isolatedPoolsLiquidityTotal)
      .plus(vaultLiquidityTotal)

    return { assetsTotal, liquidityTotal }
  }, [
    balancesWithPrice,
    isolatedPoolsLiquidity,
    positions?.all,
    vaultLiquidity,
  ])

  const main = mainAccount.data
  const giga = gigaAccount.data
  const bil = bilPoolPosition.data
  const supplyByMarket = {
    main: main?.totalLiquidityUsd || "0",
    giga: giga?.totalLiquidityUsd || "0",
    bil: String(bil?.totalCollateralUsd ?? 0),
  }
  const borrowByMarket = {
    main: main?.totalBorrowsUsd || "0",
    giga: giga?.totalBorrowsUsd || "0",
    bil: String(bil?.totalDebtUsd ?? 0),
  }

  const assets = assetsTotal.plus(juicerPendingUsd)
  const borrow = Big(borrowByMarket.main)
    .plus(borrowByMarket.giga)
    .plus(borrowByMarket.bil)

  const isAssetsLoading = !isBalanceSettled || juicer.isLoading
  const isLiquidityLoading =
    isLoadingIsolatedPoolsLiquidity ||
    isLoadingPositions ||
    isLoadingVaultLiquidity
  const isBorrowLoading =
    mainAccount.isLoading ||
    gigaAccount.isLoading ||
    (!!evmAddress && bilPoolPosition.isPending)

  return {
    // Looper collateral and debt sit in the position contracts, so no balance
    // or market account above holds them
    netWorth: assets
      .plus(liquidityTotal)
      .minus(borrow)
      .plus(looper.netValueUsd ?? 0)
      .toString(),
    isNetWorthMissingLooper: !looper.isLoading && looper.netValueUsd === null,
    isNetWorthLoading:
      isAssetsLoading ||
      isLiquidityLoading ||
      isBorrowLoading ||
      looper.isLoading,
    looper,
    assets: assets.toString(),
    isAssetsLoading,
    liquidity: liquidityTotal.toString(),
    isLiquidityLoading,
    supply: Big(supplyByMarket.main)
      .plus(supplyByMarket.giga)
      .plus(supplyByMarket.bil)
      .toString(),
    borrow: borrow.toString(),
    supplyByMarket,
    borrowByMarket,
    isBorrowLoading,
  }
}
