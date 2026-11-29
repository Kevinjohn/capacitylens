import vine from '@vinejs/vine'
import { writableFields } from '@capacitylens/shared/types/entityFields'
import {
  entityField,
  entityId,
  hasEntity,
  hasOperation,
  requireChanges,
  uuid,
} from '#validators/planning/fields'

const clientFields = {
  name: entityField('clients', 'name'),
  color: entityField('clients', 'color'),
  isPrivate: entityField('clients', 'isPrivate').optional(),
  codeName: entityField('clients', 'codeName').optional(),
}
const projectFields = {
  name: entityField('projects', 'name'),
  color: entityField('projects', 'color'),
  isPrivate: entityField('projects', 'isPrivate').optional(),
  codeName: entityField('projects', 'codeName').optional(),
  clientId: entityField('projects', 'clientId'),
}

const catalogueCreate = vine.union([
  vine.union.if(
    (value) => hasEntity(value, 'clients'),
    vine.object({
      entity: vine.literal('clients'),
      id: uuid(),
      fields: vine.object(clientFields),
    })
  ),
  vine.union.if(
    (value) => hasEntity(value, 'projects'),
    vine.object({
      entity: vine.literal('projects'),
      id: uuid(),
      fields: vine.object(projectFields),
    })
  ),
  vine.union.if(
    (value) => hasEntity(value, 'phases'),
    vine.object({
      entity: vine.literal('phases'),
      id: uuid(),
      fields: vine.object({
        name: entityField('phases', 'name'),
        projectId: entityField('phases', 'projectId'),
      }),
    })
  ),
  vine.union.if(
    (value) => hasEntity(value, 'activities'),
    vine.object({
      entity: vine.literal('activities'),
      id: uuid(),
      fields: vine.object({
        name: entityField('activities', 'name'),
        kind: entityField('activities', 'kind'),
        projectId: entityField('activities', 'projectId'),
        phaseId: entityField('activities', 'phaseId'),
      }),
    })
  ),
  vine.union.else(
    vine.object({
      entity: vine.literal('disciplines'),
      id: uuid(),
      // The server appends a new discipline after the company's highest sort order.
      fields: vine.object({
        name: entityField('disciplines', 'name'),
        color: entityField('disciplines', 'color'),
      }),
    })
  ),
])

export const clientChanges = vine
  .object({
    name: entityField('clients', 'name').optional(),
    color: entityField('clients', 'color').optional(),
    isPrivate: entityField('clients', 'isPrivate').optional(),
    codeName: entityField('clients', 'codeName').optional(),
  })
  // `builtin` is set only by the server, so a client change cannot name it.
  .use(requireChanges(['name', 'color', 'isPrivate', 'codeName']))

export const projectChanges = vine
  .object({
    name: entityField('projects', 'name').optional(),
    color: entityField('projects', 'color').optional(),
    clientId: entityField('projects', 'clientId').optional(),
    isPrivate: entityField('projects', 'isPrivate').optional(),
    codeName: entityField('projects', 'codeName').optional(),
  })
  .use(requireChanges(writableFields('projects')))

export const phaseChanges = vine
  .object({
    name: entityField('phases', 'name').optional(),
    projectId: entityField('phases', 'projectId').optional(),
  })
  .use(requireChanges(writableFields('phases')))

export const activityChanges = vine
  .object({
    name: entityField('activities', 'name').optional(),
    kind: entityField('activities', 'kind').optional(),
    projectId: entityField('activities', 'projectId').optional(),
    phaseId: entityField('activities', 'phaseId').optional(),
  })
  .use(requireChanges(writableFields('activities')))

export const disciplineChanges = vine
  .object({
    name: entityField('disciplines', 'name').optional(),
    color: entityField('disciplines', 'color').optional(),
    sortOrder: entityField('disciplines', 'sortOrder').optional(),
  })
  .use(requireChanges(writableFields('disciplines')))

const catalogueChanges = vine.union([
  vine.union.if(
    (value) => hasEntity(value, 'clients'),
    vine.object({
      entity: vine.literal('clients'),
      id: entityId(),
      changes: clientChanges,
    })
  ),
  vine.union.if(
    (value) => hasEntity(value, 'projects'),
    vine.object({
      entity: vine.literal('projects'),
      id: entityId(),
      changes: projectChanges,
    })
  ),
  vine.union.if(
    (value) => hasEntity(value, 'phases'),
    vine.object({
      entity: vine.literal('phases'),
      id: entityId(),
      changes: phaseChanges,
    })
  ),
  vine.union.if(
    (value) => hasEntity(value, 'activities'),
    vine.object({
      entity: vine.literal('activities'),
      id: entityId(),
      changes: activityChanges,
    })
  ),
  vine.union.else(
    vine.object({
      entity: vine.literal('disciplines'),
      id: entityId(),
      changes: disciplineChanges,
    })
  ),
])

const catalogueDelete = vine.union([
  vine.union.if(
    (value) => hasEntity(value, 'phases'),
    vine.object({ entity: vine.literal('phases'), id: entityId() })
  ),
  vine.union.else(vine.object({ entity: vine.literal('disciplines'), id: entityId() })),
])

const catalogueLifecycleEntity = vine.union([
  vine.union.if(
    (value) => hasEntity(value, 'clients'),
    vine.object({ entity: vine.literal('clients'), id: entityId() })
  ),
  vine.union.if(
    (value) => hasEntity(value, 'projects'),
    vine.object({ entity: vine.literal('projects'), id: entityId() })
  ),
  vine.union.else(vine.object({ entity: vine.literal('activities'), id: entityId() })),
])

export const catalogueIntent = vine.union([
  vine.union.if(
    (value) => hasOperation(value, 'catalogue.create'),
    vine.object({ operation: vine.literal('catalogue.create'), entity: catalogueCreate })
  ),
  vine.union.if(
    (value) => hasOperation(value, 'catalogue.update'),
    vine.object({ operation: vine.literal('catalogue.update'), entity: catalogueChanges })
  ),
  vine.union.if(
    (value) => hasOperation(value, 'catalogue.archive') || hasOperation(value, 'catalogue.restore'),
    vine.object({
      operation: vine.enum(['catalogue.archive', 'catalogue.restore'] as const),
      entity: catalogueLifecycleEntity,
    })
  ),
  vine.union.else(
    vine.object({ operation: vine.literal('catalogue.delete'), entity: catalogueDelete })
  ),
])
