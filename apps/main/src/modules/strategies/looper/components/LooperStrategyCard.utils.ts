export const best = (values: (number | null | undefined)[]) => {
  const known = values.filter((v): v is number => v !== null && v !== undefined)
  return known.length ? Math.max(...known) : null
}
