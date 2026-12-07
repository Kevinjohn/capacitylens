import { useCallback, useEffect, useRef, useState } from 'react'

/** The longest search a list accepts, matching the server's limit on searched reads. */
export const LIST_SEARCH_MAX_LENGTH = 200

/**
 * Holds a search field's text and commits its trimmed value after `delayMs` without typing, so a
 * server-searched list sends one read per pause rather than one per key. Clearing commits at once.
 * Control characters, such as a tab in pasted text, are searched as spaces, since the server
 * refuses them. `commit` runs only when the trimmed text differs from `committed`.
 */
export function useListSearch({
  committed,
  commit,
  delayMs = 300,
}: {
  committed: string
  commit(search: string): void
  delayMs?: number
}) {
  const [input, setInput] = useState(committed)
  const commitRef = useRef(commit)
  useEffect(() => {
    commitRef.current = commit
  }, [commit])
  useEffect(() => {
    const next = input.replaceAll(/\p{Cc}+/gu, ' ').trim()
    if (next === committed) return
    if (next === '') {
      commitRef.current('')
      return
    }
    const timer = setTimeout(() => commitRef.current(next), delayMs)
    return () => clearTimeout(timer)
  }, [input, committed, delayMs])
  // Emptying the text commits at once through the effect above, without waiting for the pause.
  const clear = useCallback(() => setInput(''), [])
  return { input, setInput, clear }
}
