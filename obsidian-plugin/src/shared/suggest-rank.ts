/**
 * Order of the path suggestions shown under a settings field.
 */

/** Rank of an item whose own name starts with the typed text. */
const NAME_STARTS = 0;
/** Rank of an item whose own name contains the typed text further in. */
const NAME_CONTAINS = 1;
/** Rank of an item that matches only through the name of a folder above it. */
const FOLDER_ONLY = 2;

/**
 * Rank one matching path: the lower the number, the earlier it is shown.
 *
 * @param lowerPath Vault path in lower case, already known to contain the query.
 * @param lowerQuery Typed text in lower case.
 * @returns One of the three ranks above.
 */
function rankOf(lowerPath: string, lowerQuery: string): number {
  // The item's own name is the last part of its path: a note's file name or
  // a folder's name.
  const name = lowerPath.slice(lowerPath.lastIndexOf("/") + 1);
  if (name.startsWith(lowerQuery)) return NAME_STARTS;
  if (name.includes(lowerQuery)) return NAME_CONTAINS;
  return FOLDER_ONLY;
}

/**
 * Keep the items whose path contains the typed text and put the likeliest
 * first: a match in the item's own name comes before a match only in a
 * folder name. Obsidian shows the first hundred suggestions only, and typed
 * text that is also part of a folder name matches every note below that
 * folder, which would otherwise push the note the user is typing out of sight.
 *
 * @param items Vault files or folders, each with its vault path.
 * @param query Text typed into the field; upper and lower case are the same.
 * @returns A new list of the matching items; items of the same rank are in
 *   path order. Nothing typed returns every item in path order.
 */
export function rankPathMatches<T extends { path: string }>(items: readonly T[], query: string): T[] {
  const lowerQuery = query.toLowerCase();
  return items
    .map((item) => ({ item, lowerPath: item.path.toLowerCase() }))
    .filter(({ lowerPath }) => lowerPath.includes(lowerQuery))
    .map(({ item, lowerPath }) => ({ item, rank: rankOf(lowerPath, lowerQuery) }))
    .sort((a, b) => a.rank - b.rank || a.item.path.localeCompare(b.item.path))
    .map(({ item }) => item);
}
