import { Fragment } from 'react'
import type { ComponentProps, ReactNode } from 'react'
import { Item, ItemActions, ItemContent, ItemGroup, ItemSeparator } from '@/components/ui/item'
import { DeleteButton, EditButton } from './crudButtons'

/** Rows of one entity list, each with an edit and a remove action. */
export interface EntityRowsProps<T extends { id: string }> {
  rows: readonly T[]
  /** `data-testid` of each row. */
  rowTestId: string
  /** `data-testid` of the group that holds the rows, when a page needs one. */
  groupTestId?: string
  contentClassName?: string
  renderContent: (row: T) => ReactNode
  /** Actions shown before Edit, such as a favourite toggle. */
  renderLeadingActions?: (row: T) => ReactNode
  /** Extra row attributes, such as the selected row's focus target. */
  rowProps?: (row: T) => Omit<ComponentProps<typeof Item>, 'children'>
  editLabel: (row: T) => string
  removeLabel: (row: T) => string
  onEdit: (row: T) => void
  onRemove: (row: T) => void
}

/** Renders entity list rows with the shared edit and remove actions. */
export function EntityRows<T extends { id: string }>({
  rows,
  rowTestId,
  groupTestId,
  contentClassName,
  renderContent,
  renderLeadingActions,
  rowProps,
  editLabel,
  removeLabel,
  onEdit,
  onRemove,
}: EntityRowsProps<T>) {
  return (
    <ItemGroup data-testid={groupTestId} className="rounded-md border bg-card">
      {rows.map((row, index) => (
        <Fragment key={row.id}>
          {index > 0 && <ItemSeparator />}
          <Item
            size="sm"
            role="listitem"
            data-testid={rowTestId}
            className="rounded-none"
            {...rowProps?.(row)}
          >
            <ItemContent className={contentClassName}>{renderContent(row)}</ItemContent>
            <ItemActions>
              {renderLeadingActions?.(row)}
              <EditButton label={editLabel(row)} onClick={() => onEdit(row)} />
              <DeleteButton label={removeLabel(row)} onClick={() => onRemove(row)} />
            </ItemActions>
          </Item>
        </Fragment>
      ))}
    </ItemGroup>
  )
}
