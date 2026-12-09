import { Plus, Users } from 'lucide-react'
import type { Resource } from '@capacitylens/shared/types/entities'
import { m } from '@/i18n'
import { AddButton, ColorSwatch, EmptyState, SectionHelp } from '@/components/common/ui'
import { EntityRows } from '@/components/common/EntityRows'
import { ClientPagedListContent } from '@/components/common/ClientPagedListContent'
import { useClientPagedList } from '@/components/common/useClientPagedList'
import { Separator } from '@/components/ui/separator'
import { getExternalExplainer } from '@/lib/externalCopy'
import { NEUTRAL_COLOR } from '@/lib/palette'
import { FavouriteButton } from './FavouriteButton'

/** External resources and handlers available in the resource list. */
export interface ExternalResourceSectionProps {
  externals: Resource[]
  onAdd: () => void
  onEdit: (resource: Resource) => void
  onRequestArchive: (resource: Resource) => void
}

/** Lists external resources separately from people on the team. */
export function ExternalResourceSection({
  externals,
  onAdd,
  onEdit,
  onRequestArchive,
}: ExternalResourceSectionProps) {
  // The row shows the name and the job title; the line break keeps a search from spanning both.
  const list = useClientPagedList(
    externals,
    (resource) => `${resource.name ?? ''}\n${resource.jobTitle}`
  )
  return (
    <section aria-labelledby="external-heading">
      <Separator className="mt-8" />
      <div className="mb-4 mt-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-1">
          <h2 id="external-heading" className="text-lg font-semibold">
            {m.list_resources_external_heading()}
          </h2>
          <SectionHelp title={m.list_resources_external_heading()}>
            {getExternalExplainer()}
          </SectionHelp>
        </div>
        <AddButton label={m.list_resources_add_external()} onClick={onAdd} />
      </div>
      {externals.length === 0 ? (
        <EmptyState
          icon={Users}
          description={m.list_resources_external_empty_desc()}
          action={{
            label: m.list_resources_external_empty_action(),
            onClick: onAdd,
            icon: Plus,
            requiresEdit: true,
          }}
        >
          {m.list_resources_external_empty()}
        </EmptyState>
      ) : (
        <ClientPagedListContent list={list} name={m.list_resources_external_heading()}>
          {(pageRows) => (
            <EntityRows
              rows={pageRows}
              rowTestId="external-row"
              contentClassName="flex-row flex-wrap items-center gap-2"
              renderContent={(resource) => (
                <>
                  <ColorSwatch color={NEUTRAL_COLOR} />
                  <span className="font-medium">{resource.name ?? resource.jobTitle}</span>
                  {resource.name && resource.jobTitle && (
                    <span className="text-sm text-muted-foreground">· {resource.jobTitle}</span>
                  )}
                </>
              )}
              renderLeadingActions={(resource) => <FavouriteButton resource={resource} />}
              editLabel={(resource) =>
                m.list_edit_aria({ name: resource.name ?? resource.jobTitle })
              }
              removeLabel={(resource) =>
                m.list_resources_archive_aria({ name: resource.name ?? resource.jobTitle })
              }
              onEdit={onEdit}
              onRemove={onRequestArchive}
            />
          )}
        </ClientPagedListContent>
      )}
    </section>
  )
}
