/**
 * @fileoverview index.tsx
 *
 * An experiment with a forgiving search: type "tstr" and still find "toaster".
 */

import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { ITEMS } from './-mock-data/items'
import styles from './fuzzy-search.module.css'

/** Puts this page at `/dev/fuzzy-search`. */
export const Route = createFileRoute('/dev/fuzzy-search/')({
  component: FuzzySearch,
})

/**
 * Checks whether all letters appear in a word, in the right order but with others in between.
 * It gives the position of each one, or nothing when they do not all appear.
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

/** Shows a word with the matching letters in bold. */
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

/** Draws the search box, and the words that match so far. */
function FuzzySearch() {
  const [query, setQuery] = useState('')

  /** The words that match, each with the positions of its letters. */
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
