export type StepSearch = {
  phrase: string
  /** the list's height before searching, held so the modal doesn't move while typing */
  listHeight: number
}

export const NO_SEARCH: StepSearch = { phrase: "", listHeight: 0 }

export type StepSearchProps = {
  search: StepSearch
  onSearch: (search: StepSearch) => void
}
