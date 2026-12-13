import { useEffect, useState } from 'react'

type SectionLink = { id: string; label: string }

/** Links to existing sections without discarding search text, pages or unsaved form input. */
export function SectionLinks({
  label,
  sections,
}: {
  label: string
  sections: readonly SectionLink[]
}) {
  // A direct link can arrive before lazy page content has rendered.
  const [initialHash] = useState(() => window.location.hash)
  const target = sections.find(({ id }) => initialHash === `#${id}`)?.id
  useEffect(() => {
    if (!target) return
    const section = document.getElementById(target)
    section?.scrollIntoView({ block: 'start' })
    section?.focus({ preventScroll: true })
  }, [target])
  if (sections.length < 2) return null
  return (
    <nav aria-label={label} className="mb-5 flex flex-wrap gap-x-5 gap-y-1 border-b pb-2">
      {sections.map(({ id, label: text }) => (
        <a
          key={id}
          href={`#${id}`}
          className="inline-flex min-h-8 items-center text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {text}
        </a>
      ))}
    </nav>
  )
}
