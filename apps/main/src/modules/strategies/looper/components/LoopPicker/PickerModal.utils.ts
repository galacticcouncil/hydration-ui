import { type PickerItem } from "@/modules/strategies/looper/components/LoopPicker/PickerModal"

export const sortAvailableFirst = (items: PickerItem[]) =>
  items.toSorted((a, b) => Number(!!a.reason) - Number(!!b.reason))
