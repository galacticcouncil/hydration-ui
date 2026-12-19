import { type PickerItem } from "@/modules/strategies/multiply/components/PickerModal"

export const sortAvailableFirst = (items: PickerItem[]) =>
  items.toSorted((a, b) => Number(!!a.reason) - Number(!!b.reason))
