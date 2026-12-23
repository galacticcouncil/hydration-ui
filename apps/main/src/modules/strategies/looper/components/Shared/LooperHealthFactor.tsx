import {
  HealthFactorNumber,
  HF_UNBOUNDED,
} from "@/modules/money-market/health-factor/HealthFactorNumber"

type LooperHealthFactorProps = {
  value: number
}

export const LooperHealthFactor: React.FC<LooperHealthFactorProps> = ({
  value,
}) => (
  <HealthFactorNumber
    value={Number.isFinite(value) ? String(value) : HF_UNBOUNDED}
  />
)
