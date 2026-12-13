import { useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router'

/** Follow a saved row between groups unless the user chose All or navigated during the save. */
export function useRevealSavedSection() {
  const { hash, key, search } = useLocation()
  const navigate = useNavigate()
  const current = useRef<string | null>(null)
  useLayoutEffect(() => {
    current.current = key
    return () => {
      current.current = null
    }
  }, [key])

  return (destination: string) => {
    if (!hash || hash === destination || current.current !== key) return
    void navigate({ search, hash: destination }, { preventScrollReset: true })
  }
}
