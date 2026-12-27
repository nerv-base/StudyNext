export function createModuleCx(
  ...sheets: ReadonlyArray<Record<string, string>>
): (...inputs: ReadonlyArray<string | false | null | undefined>) => string {
  const merged: Record<string, string> = Object.assign({}, ...sheets)
  return (...inputs) =>
    inputs
      .filter((part): part is string => typeof part === 'string' && part.length > 0)
      .flatMap((part) => part.split(/\s+/))
      .map((token) => merged[token] ?? '')
      .filter(Boolean)
      .join(' ')
}
