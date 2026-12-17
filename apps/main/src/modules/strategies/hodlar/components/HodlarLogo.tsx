import { pxToRem } from "@galacticcouncil/ui/utils"
import { type FC, useId } from "react"

type HodlarLogoProps = { size?: number }

export const HodlarLogo: FC<HodlarLogoProps> = ({ size = 24 }) => {
  const gradient = useId()
  return (
    <svg
      aria-hidden="true"
      width={pxToRem(size)}
      height={pxToRem(size)}
      viewBox="0 0 56 56"
    >
      <defs>
        <linearGradient id={gradient} x1="0" x2="1" y1="0" y2="1">
          <stop stopColor="#52e7ef" />
          <stop offset=".54" stopColor="#9884ff" />
          <stop offset="1" stopColor="#ec36af" />
        </linearGradient>
      </defs>
      <circle cx="28" cy="28" r="28" fill={`url(#${gradient})`} />
      <circle cx="28" cy="28" r="24" fill="#17132d" />
      <path
        d="M17 15h6v10c4-3 6-3 10-1v-9h6v26h-6V30c-4-2-6-2-10 1v10h-6Z"
        fill="white"
      />
      <path
        d="M28 10v8m0 18v10"
        stroke={`url(#${gradient})`}
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  )
}
