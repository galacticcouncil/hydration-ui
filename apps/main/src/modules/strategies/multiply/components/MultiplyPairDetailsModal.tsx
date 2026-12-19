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
import { LoopGroupTitle } from "@/modules/strategies/multiply/components/LoopGroupTitle"
import { PairDetails } from "@/modules/strategies/multiply/components/PairDetails"
import {
  findLoopGroup,
  isNamedGroup,
  isOfferedInGroup,
} from "@/modules/strategies/multiply/config/pairs"
import { useLoopOptions } from "@/modules/strategies/multiply/hooks/useLoopOptions"
import { type MultiplyPairRow } from "@/modules/strategies/multiply/hooks/useMultiplyPairMetrics"
import { sortDebtLoops } from "@/modules/strategies/multiply/utils/loops"

type MultiplyPairDetailsModalProps = {
  row: MultiplyPairRow | null
  onClose: () => void
}

export const MultiplyPairDetailsModal: React.FC<
  MultiplyPairDetailsModalProps
> = ({ row, onClose }) => {
  const { t } = useTranslation("strategies")
  const group = row
    ? findLoopGroup(row.pair.collateralAssetId, row.pair.debtAssetId)
    : undefined
  const named = isNamedGroup(group) ? group : null
  const title = named
    ? t("multiply.pairDetails.groupTitle", {
        group: t(`multiply.group.${named.name}`),
      })
    : t("multiply.pairDetails.subtitle")

  return (
    <Modal variant="popup" open={!!row} onOpenChange={onClose}>
      <ModalHeader
        title={title}
        customTitle={
          named && <LoopGroupTitle name={named.name} title={title} />
        }
      />
      <ModalBody>
        {/* mounted per open, so the picker starts from the clicked row */}
        {row && <PairDetailsContent initial={row} />}
      </ModalBody>
    </Modal>
  )
}

type PairDetailsContentProps = {
  initial: MultiplyPairRow
}

/** A group's row offers each of its pairs, best first; any other row is its own. */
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
  // Select sizes the icon box; the logo must match it (small = 18px)
  const assetIcon = (id: string) => {
    const AssetIcon = () => (
      <AssetLogo id={display(id).logoId} size="small" hideChain collapsed />
    )
    return AssetIcon
  }
  const collaterals = [
    ...new Set(groupRows.map((r) => r.pair.collateralAssetId)),
  ]
  // the debts loopable against the chosen collateral, best first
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
