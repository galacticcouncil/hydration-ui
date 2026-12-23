export type StepSearch = {
  phrase: string
  listHeight: number
}

export const NO_SEARCH: StepSearch = { phrase: "", listHeight: 0 }

export type StepSearchProps = {
  search: StepSearch
  onSearch: (search: StepSearch) => void
}
