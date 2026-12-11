import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { FC } from "react"
import { useTranslation } from "react-i18next"
import { formatUnits } from "viem"

import { LINKS } from "@/config/navigation"
import { SJuiceButton } from "@/modules/portfolio/overview/MyStrategies/MyStrategies.styled"
import { JuicerStrategyLogo } from "@/modules/strategies/juicer/components/JuicerStrategyLogo"
import {
  JUICER_VAULTS,
  type JuicerVaultConfig,
  vaultDisplayAssetId,
} from "@/modules/strategies/juicer/config/vaults"
import {
  remainingCapacity,
  vaultDepositState,
} from "@/modules/strategies/juicer/hooks/useJuicerVaults"
import {
  depositCapacityQuery,
  vaultStatsQuery,
} from "@/modules/strategies/juicer/hooks/useVaultReads"
import { useAssets } from "@/providers/assetsProvider"
import { useRpcProvider } from "@/providers/rpcProvider"

type JuicerAssetCtaProps = {
  /** a wallet asset; matched against each vault's collateral */
  assetId: string
  /** an existing position names its vault directly — its assetId is the display asset */
  vault?: JuicerVaultConfig
  mobile?: boolean
  isExistingPosition?: boolean
}

export const JuicerAssetCta: FC<JuicerAssetCtaProps> = ({
  assetId,
  vault: vaultProp,
  mobile = false,
  isExistingPosition = false,
}) => {
  const { t } = useTranslation("wallet")
  const { getAssetWithFallback } = useAssets()
  const rpc = useRpcProvider()
  const { featureFlags, isReady } = rpc
  const vault =
    vaultProp ?? JUICER_VAULTS.find((vault) => vault.assetId === assetId)
  const queried = vault ?? JUICER_VAULTS[0]!
  const { decimals } = getAssetWithFallback(queried.assetId)
  const enabled = isReady && featureFlags.juicerEnabled && !!vault
  const { data } = useQuery({
    ...vaultStatsQuery(rpc, queried, decimals),
    enabled,
  })
  const { data: capacity } = useQuery({
    ...depositCapacityQuery(rpc, queried),
    enabled,
  })

  // a deposit invitation only while deposit() would actually go through —
  // the same gate as the strategy table and the deposit form
  // room comes from the capacity read, the one place the cap rule lives
  const state = vaultDepositState(
    data &&
      capacity && {
        ...data,
        cap: data.tvlCap,
        ...remainingCapacity(
          data.tvlCap - Number(formatUnits(capacity.maximum, decimals)),
          data.tvlCap,
        ),
      },
  )
  if (!isReady || !featureFlags.juicerEnabled || !vault || state !== "open")
    return null

  const { symbol } = getAssetWithFallback(vault.assetId)

  return (
    <SJuiceButton
      variant="transparent"
      size={mobile ? "large" : undefined}
      mr={mobile ? undefined : "auto"}
      gridColumn={mobile ? "1 / -1" : undefined}
      asChild
    >
      <Link to={LINKS.strategiesJuicer} search={{ asset: symbol }}>
        <JuicerStrategyLogo size="small" withBackground={false} />
        {t(
          isExistingPosition
            ? "myAssets.actions.juicerDepositMore"
            : "myAssets.actions.juicerDeposit",
          {
            symbol: isExistingPosition
              ? getAssetWithFallback(vaultDisplayAssetId(vault)).symbol
              : symbol,
          },
        )}
      </Link>
    </SJuiceButton>
  )
}
