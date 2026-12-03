/**
 * Whether a query is fetching and has no result for its current arguments yet. RTK Query keeps the previous
 * arguments' result in `data` meanwhile, so a view that reads `data` would show the previous date range's numbers
 * under the new range's dates for as long as the request takes. Views that depend on the date range read
 * `currentData` instead and show their loading state while this is true.
 */
export function awaiting(query: { isFetching: boolean; currentData?: unknown }): boolean {
  return query.isFetching && query.currentData === undefined;
}
