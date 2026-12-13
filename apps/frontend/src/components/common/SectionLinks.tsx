import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'
import { useLocation } from 'react-router'
import { m } from '@/i18n'
import { SectionNav } from './SectionNav'

const ActiveSection = createContext('')

/** A missing or unrelated fragment keeps every list available, including selected rows. */
export function SectionLinks({
  label,
  sections,
  children,
}: {
  label: string
  sections: readonly { id: string; label: string }[]
  children: ReactNode
}) {
  const { hash, search } = useLocation()
  const selected = sections.find(({ id }) => hash === `#${id}`)?.id ?? ''
  return (
    <ActiveSection.Provider value={selected}>
      <SectionNav
        label={label}
        value={selected}
        search={search}
        options={
          sections.length > 1
            ? [
                { value: '', label: m.list_sections_all() },
                ...sections.map(({ id, label: name }) => ({ value: id, label: name })),
              ]
            : []
        }
      >
        <div className="flex flex-col gap-6">{children}</div>
      </SectionNav>
    </ActiveSection.Provider>
  )
}

/** Keep searches and page positions mounted when switching between groups. */
export function SectionPanel({ id, children }: { id: string; children: ReactNode }) {
  const selected = useContext(ActiveSection)
  return <div hidden={selected !== '' && id !== selected}>{children}</div>
}
