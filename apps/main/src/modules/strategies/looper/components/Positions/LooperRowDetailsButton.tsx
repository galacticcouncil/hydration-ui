import { ButtonTransparent, Icon } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { ChevronRight } from "lucide-react"
import { useTranslation } from "react-i18next"

type LooperRowDetailsButtonProps = {
  onClick: () => void
}

export const LooperRowDetailsButton: React.FC<LooperRowDetailsButtonProps> = ({
  onClick,
}) => {
  const { t } = useTranslation("common")

  return (
    <ButtonTransparent
      aria-label={t("details")}
      aria-haspopup="dialog"
      sx={{ flexShrink: 0 }}
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
    >
      <Icon
        component={ChevronRight}
        size="m"
        color={getToken("icons.onSurface")}
      />
    </ButtonTransparent>
  )
}
