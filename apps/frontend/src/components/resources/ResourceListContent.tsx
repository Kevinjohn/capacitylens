import { Plus, Users } from 'lucide-react'
import type { Resource, ResourceKind } from '@capacitylens/shared/types/entities'
import { m } from '@/i18n'
import { AddButton, ColorSwatch, EmptyState } from '@/components/common/ui'
import { EntityRows } from '@/components/common/EntityRows'
import { ClientPagedListContent } from '@/components/common/ClientPagedListContent'
import { useClientPagedList } from '@/components/common/useClientPagedList'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { resolveResourceDisplayName } from '@/lib/metadata'
import { FavouriteButton } from './FavouriteButton'
import { ExternalResourceSection } from './ExternalResourceSection'
import type { ResourceListModel } from './useResourceListModel'

type ResourceListContentProps = {
  model: ResourceListModel
  onAdd: (kind: ResourceKind) => void
  onEdit: (resource: Resource) => void
  onRequestArchive: (resource: Resource) => void
  onAddExternal: () => void
  onEditExternal: (resource: Resource) => void
  onRequestExternalArchive: (resource: Resource) => void
}

/** Displays resource rows and empty states from an already prepared list model. */
export function ResourceListContent(props: ResourceListContentProps) {
  return (
    <>
      <PeopleSections {...props} />
      {props.model.placeholdersEnabled && <PlaceholderSection {...props} />}
      {props.model.externalEnabled && (
        <ExternalResourceSection
          externals={props.model.externals}
          onAdd={props.onAddExternal}
          onEdit={props.onEditExternal}
          onRequestArchive={props.onRequestExternalArchive}
        />
      )}
    </>
  )
}

function PeopleSections(props: ResourceListContentProps) {
  const { model } = props
  if (!model.groupByEngagement || model.people.length === 0) {
    const emptyAction =
      model.visibleCount === 0
        ? {
            description: m.list_resources_empty_desc(),
            action: {
              label: m.list_resources_empty_action(),
              onClick: () => props.onAdd('person'),
            },
          }
        : undefined
    return (
      <ResourceRows
        rows={model.people}
        name={m.list_resources_title()}
        empty={m.list_resources_empty()}
        {...(emptyAction ? { enrich: emptyAction } : {})}
        {...props}
      />
    )
  }
  return (
    <>
      <EngagementSection
        id="studio-resources-heading"
        title={m.list_resources_studio_heading()}
        rows={model.studioPeople}
        empty={m.list_resources_studio_empty()}
        {...props}
      />
      <EngagementSection
        id="supplementary-resources-heading"
        title={m.list_resources_supplementary_heading()}
        rows={model.supplementaryPeople}
        empty={m.list_resources_supplementary_empty()}
        separated
        {...props}
      />
    </>
  )
}

function PlaceholderSection(props: ResourceListContentProps) {
  return (
    <>
      <Separator className="mt-8" />
      <div className="mb-4 mt-8 flex items-center justify-between">
        <h2 className="text-lg font-semibold">{m.list_resources_placeholders_heading()}</h2>
        <AddButton
          label={m.list_resources_add_placeholder()}
          onClick={() => props.onAdd('placeholder')}
        />
      </div>
      <ResourceRows
        rows={props.model.placeholders}
        name={m.list_resources_placeholders_heading()}
        empty={m.list_resources_placeholders_empty()}
        {...props}
      />
    </>
  )
}

type EngagementSectionProps = ResourceListContentProps & {
  id: string
  title: string
  rows: Resource[]
  empty: string
  separated?: boolean
}

function EngagementSection({
  id,
  title,
  rows,
  empty,
  separated = false,
  ...props
}: EngagementSectionProps) {
  return (
    <section aria-labelledby={id}>
      {separated && <Separator className="mt-8" />}
      <h2 id={id} className="mb-4 mt-8 text-lg font-semibold">
        {title}
      </h2>
      <ResourceRows rows={rows} name={title} empty={empty} {...props} />
    </section>
  )
}

type ResourceRowsProps = ResourceListContentProps & {
  rows: Resource[]
  /** The section's heading, which names its search field and page navigation. */
  name: string
  empty: string
  enrich?: { description: string; action: { label: string; onClick: () => void } }
}

function ResourceRows({
  rows,
  name,
  empty,
  enrich,
  model,
  onEdit,
  onRequestArchive,
}: ResourceRowsProps) {
  // Placeholders share one display name, so the search also reads the job title and discipline
  // the row shows. The line break keeps a search from spanning both.
  const list = useClientPagedList(
    rows,
    (resource) => `${resolveResourceDisplayName(resource)}\n${model.buildMetadata(resource)}`
  )
  if (rows.length === 0) {
    return (
      <EmptyState
        {...(enrich
          ? {
              icon: Users,
              description: enrich.description,
              action: { ...enrich.action, icon: Plus, requiresEdit: true },
            }
          : {})}
      >
        {empty}
      </EmptyState>
    )
  }
  return (
    <ClientPagedListContent list={list} name={name}>
      {(pageRows) => (
        <EntityRows
          rows={pageRows}
          rowTestId="resource-row"
          contentClassName="flex-row flex-wrap items-center gap-2"
          renderContent={(resource) => {
            const metadata = model.buildMetadata(resource)
            return (
              <>
                <ColorSwatch color={model.resolveSwatchColor(resource)} />
                <span className="font-medium">{resolveResourceDisplayName(resource)}</span>
                {resource.kind === 'placeholder' && (
                  <Badge variant="outline">{m.list_resources_placeholder_badge()}</Badge>
                )}
                {metadata && (
                  <span className="text-sm text-muted-foreground">{` · ${metadata}`}</span>
                )}
              </>
            )
          }}
          renderLeadingActions={(resource) =>
            resource.kind === 'person' && <FavouriteButton resource={resource} />
          }
          editLabel={(resource) => m.list_edit_aria({ name: resolveResourceDisplayName(resource) })}
          removeLabel={(resource) =>
            m.list_resources_archive_aria({ name: resolveResourceDisplayName(resource) })
          }
          onEdit={onEdit}
          onRemove={onRequestArchive}
        />
      )}
    </ClientPagedListContent>
  )
}
