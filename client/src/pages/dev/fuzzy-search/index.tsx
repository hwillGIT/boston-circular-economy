import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { ITEMS } from './-mock-data/items'
import styles from './fuzzy-search.module.css'

export const Route = createFileRoute('/dev/fuzzy-search/')({
  component: FuzzySearch,
})

/**
 * Matches a query against an item as a case-insensitive subsequence.
 *
 * @remarks
 * The scan walks the item once. Each item character that equals the next unmatched query character
 * records its index, and the query advances. The match succeeds when every query character found
 * its turn, so the matched characters keep the order of the query.
 *
 * @param query - The search text. It is lowercased and not trimmed.
 * @param item - The item text. It is lowercased for the comparison.
 * @returns The indices of the matched characters in `item`, one for each query character. An empty
 *   query gives `[]`. `null` means the query is not a subsequence of the item.
 *
 * @example
 * fuzzyMatchIndices('jkt', 'jacket'); // [0, 3, 5]
 * fuzzyMatchIndices('JKT', 'Jacket'); // [0, 3, 5]
 * fuzzyMatchIndices('aa', 'banana'); // [1, 3]
 * fuzzyMatchIndices('tkj', 'jacket'); // null
 * fuzzyMatchIndices('', 'jacket'); // []
 */
function fuzzyMatchIndices(query: string, item: string): number[] | null {
  const q = query.toLowerCase()
  const s = item.toLowerCase()
  const indices: number[] = []
  let qi = 0
  for (let i = 0; i < s.length && qi < q.length; i++) {
    if (s[i] === q[qi]) {
      indices.push(i)
      qi++
    }
  }
  return qi === q.length ? indices : null
}

/** Renders the item one character at a time: a `b` element for each matched index, a `span` for the rest. */
function HighlightedItem({ item, matchIndices }: { item: string; matchIndices: number[] }) {
  const matched = new Set(matchIndices)
  return (
    <>
      {item.split('').map((char, i) =>
        matched.has(i) ? <b key={i}>{char}</b> : <span key={i}>{char}</span>
      )}
    </>
  )
}

/**
 * Renders the fuzzy search page: a text input and the list of items that match its text.
 *
 * @remarks
 * 1. State. `query` holds the input text and starts empty.
 * 2. Match. Each entry of `ITEMS` goes through `fuzzyMatchIndices`. The entries that match keep
 *    their indices, in the order of `ITEMS`.
 * 3. Render. An empty query shows the heading and the input. A query shows a list with one
 *    highlighted entry for each match, or the text `No results` for no match.
 *
 * For `ITEMS`, the query `jkt` matches one entry, `jacket`. The query `kt` matches 9 entries,
 * and `zzz` matches none.
 */
function FuzzySearch() {
  const [query, setQuery] = useState('')

  const results = ITEMS.flatMap((item) => {
    const matchIndices = fuzzyMatchIndices(query, item)
    return matchIndices ? [{ item, matchIndices }] : []
  })

  return (
    <main>
      <h1>Fuzzy Search</h1>
      <input
        type="text"
        placeholder="Search..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {query && (
        <div className={styles.resultsBox}>
          <ul className={styles.resultsList}>
            {results.length > 0 ? (
              results.map(({ item, matchIndices }) => (
                <li key={item}>
                  <HighlightedItem item={item} matchIndices={matchIndices} />
                </li>
              ))
            ) : (
              <li>No results</li>
            )}
          </ul>
        </div>
      )}
    </main>
  )
}
