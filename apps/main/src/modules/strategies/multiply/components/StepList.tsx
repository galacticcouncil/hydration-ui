import { Box, ScrollArea, SearchInput } from "@galacticcouncil/ui/components"
import { pxToRem } from "@galacticcouncil/ui/utils"
import { useRef } from "react"
import { useTranslation } from "react-i18next"

import { type StepSearchProps } from "@/modules/strategies/multiply/components/StepList.utils"

type StepListProps = StepSearchProps & {
  children: React.ReactNode
}

export const StepList: React.FC<StepListProps> = ({
  search,
  onSearch,
  children,
}) => {
  const { t } = useTranslation("common")
  const listRef = useRef<HTMLDivElement>(null)

  return (
    <>
      <Box px="var(--modal-content-padding)" pb="base">
        <SearchInput
          customSize="small"
          aria-label={t("search.placeholder.assets")}
          placeholder={t("search.placeholder.assets")}
          value={search.phrase}
          onChange={(e) =>
            onSearch({
              phrase: e.target.value,
              listHeight: search.phrase
                ? search.listHeight
                : (listRef.current?.offsetHeight ?? 0),
            })
          }
        />
      </Box>
      <ScrollArea sx={{ height: "auto" }}>
        <Box
          ref={listRef}
          maxHeight={LIST_MAX_HEIGHT}
          sx={{
            minHeight: search.phrase
              ? LIST_MAX_HEIGHT.map(
                  (max) => `min(${search.listHeight}px, ${max})`,
                )
              : undefined,
          }}
        >
          {children}
        </Box>
      </ScrollArea>
    </>
  )
}

// the rest of the modal, search row included
const LIST_MAX_HEIGHT = ["100dvh", "75dvh"].map(
  (viewport) => `calc(${viewport} - ${pxToRem(320)})`,
)
