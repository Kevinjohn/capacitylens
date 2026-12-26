import { describe, it, expect } from 'vitest'
import { compareByDisciplineOrder } from './selectors'
import type { Discipline } from '@capacitylens/shared/types/entities'

describe('byDisciplineOrder (scheduler grouping)', () => {
  const disc = (id: string, name: string, sortOrder: number): Discipline => ({
    id,
    companyId: 'acct-test',
    name,
    sortOrder,
    color: null,
    createdAt: 't',
    updatedAt: 't',
  })

  it('orders by sortOrder, then name as a stable tiebreak on equal sortOrder', () => {
    const list = [disc('a', 'Zeta', 1), disc('b', 'Alpha', 1), disc('c', 'Beta', 0)]
    expect([...list].sort(compareByDisciplineOrder).map((d) => d.name)).toEqual([
      'Beta',
      'Alpha',
      'Zeta',
    ])
  })
})
