import { useState } from 'react'

/**
 * Whether something `shown` now stays shown: while `pending`, it keeps showing if it showed when
 * the last read settled.
 */
export function useShownUntilSettled(shown: boolean, pending: boolean): boolean {
  const [settledShown, setSettledShown] = useState(shown)
  if (!pending && settledShown !== shown) setSettledShown(shown)
  return shown || (pending && settledShown)
}
