import { DataTable, Stack } from "@galacticcouncil/ui/components"
import { useState } from "react"

import { LooperPositionModals } from "@/modules/strategies/looper/components/ManagePosition/LooperPositionModals"
import { LooperPositionDetailModal } from "@/modules/strategies/looper/components/Positions/LooperPositionDetailModal"
import {
  type LooperPositionRowActionsProps,
  type LooperPositionTableRow,
} from "@/modules/strategies/looper/components/Positions/LooperPositionRowActions"
import { useLooperPositionsColumns } from "@/modules/strategies/looper/components/Positions/LooperPositionsTable.columns"
import { SKindPositionsTable } from "@/modules/strategies/looper/components/Positions/LooperPositionsTable.styled"
import { useLooperPositionWrites } from "@/modules/strategies/looper/hooks/useLooperPositionWrites"
import {
  type LooperPositionRow,
  type LooperPositionSection,
} from "@/modules/strategies/looper/utils/positions"

type LooperPositionsTableProps = {
  sections: LooperPositionSection[]
}

export const LooperPositionsTable: React.FC<LooperPositionsTableProps> = ({
  sections,
}) => {
  const writes = useLooperPositionWrites()
  const { withdraw, close, resume } = writes
  const [modal, setModal] = useState<
    Parameters<LooperPositionRowActionsProps["onAction"]>[0] | null
  >(null)
  const actions = { onAction: setModal, onResume: resume.mutate }
  const columns = {
    yield: useLooperPositionsColumns({ kind: "yield", ...actions }),
    directional: useLooperPositionsColumns({ kind: "directional", ...actions }),
  }

  const isExiting = withdraw.isPending || close.isPending
  const toTableRow = (row: LooperPositionRow): LooperPositionTableRow => ({
    ...row,
    isExiting,
    isResuming: resume.isPending && resume.variables.id === row.position.id,
  })
  const modalRow = sections
    .flatMap(({ rows }) => rows)
    .find(({ position }) => position.id === modal?.position.id)

  return (
    <>
      <Stack gap="base">
        {sections.map(({ kind, rows }) => (
          <SKindPositionsTable key={kind}>
            <DataTable
              variant="cards"
              size="small"
              data={rows.map(toTableRow)}
              columns={columns[kind]}
              getRowId={({ position }) => position.address}
              onRowClick={({ position }) =>
                setModal({ action: "detail", position })
              }
            />
          </SKindPositionsTable>
        ))}
      </Stack>
      {modal?.action === "detail" && modalRow && (
        <LooperPositionDetailModal
          row={modalRow}
          writes={writes}
          onClose={() => setModal(null)}
        />
      )}
      {modal && modal.action !== "detail" && modalRow && (
        <LooperPositionModals
          action={modal.action}
          positionAtOpen={modal.position}
          row={modalRow}
          writes={writes}
          onClose={() => setModal(null)}
        />
      )}
    </>
  )
}
