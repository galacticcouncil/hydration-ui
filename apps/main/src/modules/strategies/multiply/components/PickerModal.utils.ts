import { type PickerItem } from "@/modules/strategies/multiply/components/PickerModal"

// stable: search order is kept within each group
export const sortAvailableFirst = (items: PickerItem[]) =>
  items.toSorted((a, b) => Number(!!a.reason) - Number(!!b.reason))
