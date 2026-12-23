import { useParams } from "@tanstack/react-router"

import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { useLooperPositions } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { useRpcProvider } from "@/providers/rpcProvider"

const OwnedPositionCrumb: React.FC<{ id: string }> = ({ id }) => {
  const display = useResolveAssetDisplay()
  const { data: positions, closed } = useLooperPositions()
  const position = [...positions, ...closed].find(
    (position) => position.id.toString() === id,
  )

  if (!position) return `#${id}`

  const { collateralAssetId, debtAssetId } = position.pair
  return `${display(collateralAssetId).symbol}/${display(debtAssetId).symbol} #${id}`
}

export const LooperPositionCrumb: React.FC = () => {
  const params = useParams({
    from: "/strategies/looper/positions/$id",
    shouldThrow: false,
  })
  const { isReady } = useRpcProvider()

  if (!params) return null

  return isReady ? <OwnedPositionCrumb id={params.id} /> : `#${params.id}`
}
