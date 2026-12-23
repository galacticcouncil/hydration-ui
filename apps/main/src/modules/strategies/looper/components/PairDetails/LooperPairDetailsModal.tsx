import {
  Grid,
  Modal,
  ModalBody,
  ModalHeader,
  Select,
  Stack,
} from "@galacticcouncil/ui/components"
import { pxToRem } from "@galacticcouncil/ui/utils"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { AssetLogo } from "@/components/AssetLogo"
import { AppSkeleton } from "@/modules/layout/components/LayoutSkeleton"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { PairDetails } from "@/modules/strategies/looper/components/PairDetails/PairDetails"
import { LoopGroupTitle } from "@/modules/strategies/looper/components/Shared/LoopGroupTitle"
import {
  findLoopGroup,
  isNamedGroup,
  isOfferedInGroup,
} from "@/modules/strategies/looper/config/pairs"
import { type LooperPairRow } from "@/modules/strategies/looper/hooks/useLooperPairMetrics"
import {
  LoopOptionsProvider,
  useLoopOptions,
} from "@/modules/strategies/looper/hooks/useLoopOptions"
import { sortDebtLoops } from "@/modules/strategies/looper/utils/loops"

type LooperPairDetailsModalProps = {
  row: LooperPairRow | null
  onClose: () => void
}

export const LooperPairDetailsModal: React.FC<LooperPairDetailsModalProps> = ({
  row,
  onClose,
}) => {
  const { t } = useTranslation("strategies")
  const group = row
    ? findLoopGroup(row.pair.collateralAssetId, row.pair.debtAssetId)
    : undefined
  const named = isNamedGroup(group) ? group : null
  const title = named
    ? t("looper.pairDetails.groupTitle", {
        group: t(`looper.group.${named.name}`),
      })
    : t("looper.pairDetails.subtitle")

  return (
    <Modal variant="popup" open={!!row} onOpenChange={onClose}>
      <ModalHeader
        title={title}
        customTitle={
          named && <LoopGroupTitle name={named.name} title={title} />
        }
      />
      <ModalBody>
        {row && (
          <LoopOptionsProvider>
            <PairDetailsContent initial={row} />
          </LoopOptionsProvider>
        )}
      </ModalBody>
    </Modal>
  )
}

const assetIcons = new Map<string, React.FC>()

const getAssetIcon = (logoId: string) => {
  const cached = assetIcons.get(logoId)
  if (cached) return cached
  const AssetIcon = () => (
    <AssetLogo id={logoId} size="small" hideChain collapsed />
  )
  assetIcons.set(logoId, AssetIcon)
  return AssetIcon
}

type PairDetailsContentProps = {
  initial: LooperPairRow
}

const PairDetailsContent: React.FC<PairDetailsContentProps> = ({ initial }) => {
  const display = useResolveAssetDisplay()
  const { options } = useLoopOptions()
  const [slug, setSlug] = useState(initial.pair.slug)

  const group = findLoopGroup(
    initial.pair.collateralAssetId,
    initial.pair.debtAssetId,
  )
  const groupRows = group
    ? sortDebtLoops(
        options?.filter((o) =>
          isOfferedInGroup(group, o.pair.collateralAssetId, o.pair.debtAssetId),
        ) ?? [],
      )
    : []
  const row = groupRows.find((r) => r.pair.slug === slug) ?? initial
  const { collateralAssetId, debtAssetId } = row.pair

  const symbol = (id: string) => display(id).symbol
  const assetIcon = (id: string) => getAssetIcon(display(id).logoId)
  const collaterals = [
    ...new Set(groupRows.map((r) => r.pair.collateralAssetId)),
  ]
  const debtRows = groupRows.filter(
    (r) => r.pair.collateralAssetId === collateralAssetId,
  )

  return (
    <Stack gap="l">
      {groupRows.length > 1 && (
        <Grid columnTemplate="1fr 1fr" gap="s">
          <Select
            fullWidth
            size="medium"
            iconSize={pxToRem(18)}
            value={collateralAssetId}
            onValueChange={(id) =>
              setSlug(
                groupRows.find((r) => r.pair.collateralAssetId === id)!.pair
                  .slug,
              )
            }
            items={collaterals.map((id) => ({
              key: id,
              label: symbol(id),
              icon: assetIcon(id),
            }))}
          />
          <Select
            fullWidth
            size="medium"
            iconSize={pxToRem(18)}
            value={debtAssetId}
            onValueChange={(id) =>
              setSlug(
                debtRows.find((r) => r.pair.debtAssetId === id)!.pair.slug,
              )
            }
            items={debtRows.map(({ pair }) => ({
              key: pair.debtAssetId,
              label: symbol(pair.debtAssetId),
              icon: assetIcon(pair.debtAssetId),
            }))}
          />
        </Grid>
      )}
      {row.data && row.collateralReserve && row.debtReserve ? (
        <PairDetails
          row={row}
          data={row.data}
          collateralReserve={row.collateralReserve}
          debtReserve={row.debtReserve}
        />
      ) : (
        <AppSkeleton />
      )}
    </Stack>
  )
}
