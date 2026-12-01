import { useState } from 'react'

type EntityListDialog<T> =
  | { kind: 'idle' }
  | { kind: 'creating' }
  | { kind: 'editing'; item: T }
  | { kind: 'confirming'; item: T }

/** Coordinates the single active create, edit or removal dialog for an entity list. */
export function useEntityListState<T>() {
  const [dialog, setDialog] = useState<EntityListDialog<T>>({ kind: 'idle' })
  return {
    dialog,
    create: () => setDialog({ kind: 'creating' }),
    edit: (item: T) => setDialog({ kind: 'editing', item }),
    confirm: (item: T) => setDialog({ kind: 'confirming', item }),
    close: () => setDialog((current) => (current === dialog ? { kind: 'idle' } : current)),
  }
}
