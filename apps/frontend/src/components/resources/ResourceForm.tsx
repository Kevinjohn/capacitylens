import { useMemo, useState } from 'react'
import { useStore } from '@/store/useStore'
import { hasDisciplinesEnabled } from '@/store/selectors'
import { useActiveScopedData, useScopedData } from '@/store/useScopedData'
import { useFieldError } from '@/hooks/useFieldError'
import { m, useLocale } from '@/i18n'
import {
  FormButtons,
  FormDialog,
  PastEndDateConfirmDialog,
  RequiredLegend,
  SegmentedField,
  SelectField,
  TextField,
} from '@/components/common/ui'
import type { Option } from '@/components/common/ui'
import { buildProjectOptions } from '@/components/common/projectOptions'
import { FieldError, FieldGroup } from '@/components/ui/field'
import { buildResourceEngagementOptions } from '@/lib/metadata'
import { resolveErrorMessage } from '@/lib/errorMessage'
import { shouldConfirmPastEndDate } from '@/lib/pastEndDate'
import { useResourceFormState } from './useResourceFormState'
import type { ResourceFormState } from './useResourceFormState'
import { useResourceSubmit } from './useResourceSubmit'
import type { ResourceSubmitDraft } from './useResourceSubmit'
import { ResourceAvailabilityFields } from './ResourceAvailabilityFields'
import type {
  Discipline,
  Resource,
  ResourceEngagement,
  ResourceKind,
} from '@capacitylens/shared/types/entities'

type ResourceFormProps = {
  resource?: Resource
  kind?: ResourceKind
  onClose: () => void
  onPersonSaved?: (engagement: ResourceEngagement) => void
}
type ResolveFormTitleOptions = { resource: Resource | undefined; isPlaceholder: boolean }
function resolveFormTitle({ resource, isPlaceholder }: ResolveFormTitleOptions) {
  if (resource) {
    return isPlaceholder
      ? m.form_resource_edit_placeholder_title()
      : m.form_resource_edit_resource_title()
  }
  return isPlaceholder
    ? m.form_resource_add_placeholder_title()
    : m.form_resource_add_resource_title()
}

type ResourceFieldsState = Pick<
  ResourceFormState,
  'name' | 'setName' | 'jobTitle' | 'setJobTitle'
> &
  Pick<ResourceFormState, 'disciplineId' | 'setDisciplineId' | 'engagement' | 'setEngagement'> &
  Pick<ResourceFormState, 'projectId' | 'setProjectId'>

type ResourceFieldsProps = {
  form: ResourceFieldsState
  isPlaceholder: boolean
  disabled: boolean
  disciplinesEnabled: boolean
  disciplines: Discipline[]
  projectOptions: Option[]
  errorField: string | null
  errorId: string
}

function ResourceFields(props: ResourceFieldsProps) {
  const {
    form,
    isPlaceholder,
    disabled,
    disciplinesEnabled,
    disciplines,
    projectOptions,
    errorField,
    errorId,
  } = props
  const disciplineOptions = disciplines.map((discipline) => ({
    value: discipline.id,
    label: discipline.name,
  }))
  return (
    <fieldset disabled={disabled} className="min-w-0">
      <FieldGroup className="gap-3">
        <TextField
          label={
            isPlaceholder ? m.form_resource_name_optional_label() : m.form_resource_name_label()
          }
          value={form.name}
          onChange={form.setName}
          required={!isPlaceholder}
          invalid={errorField === 'name'}
          describedById={errorId}
          layout="label-control"
        />
        <TextField
          label={m.form_resource_job_title_label()}
          value={form.jobTitle}
          onChange={form.setJobTitle}
          placeholder={m.form_resource_job_title_placeholder()}
          invalid={errorField === 'jobTitle'}
          describedById={errorId}
          layout="label-control"
        />
        {disciplinesEnabled && disciplines.length > 0 && (
          <SelectField
            label={m.form_resource_discipline_label()}
            value={form.disciplineId}
            onChange={form.setDisciplineId}
            options={disciplineOptions}
            placeholder={m.form_resource_discipline_none_placeholder()}
            layout="label-control"
          />
        )}
        {!isPlaceholder && (
          <SegmentedField
            label={m.form_resource_engagement_label()}
            value={form.engagement}
            onChange={form.setEngagement}
            options={buildResourceEngagementOptions()}
            disabled={disabled}
            layout="label-control"
          />
        )}
        {isPlaceholder && (
          <SelectField
            label={m.form_resource_bound_project_label()}
            value={form.projectId}
            onChange={form.setProjectId}
            options={projectOptions}
            placeholder={m.form_resource_select_project_placeholder()}
            required
            invalid={errorField === 'projectId'}
            describedById={errorId}
            layout="label-control"
          />
        )}
      </FieldGroup>
    </fieldset>
  )
}

type ResourceFormBodyProps = {
  form: ResourceFormState
  isPlaceholder: boolean
  isPerson: boolean
  disabled: boolean
  disciplinesEnabled: boolean
  disciplines: Discipline[]
  projectOptions: Option[]
  error: string | null
  errorField: string | null
  errorId: string
}

function ResourceFormBody({
  form,
  isPlaceholder,
  isPerson,
  disabled,
  disciplinesEnabled,
  disciplines,
  projectOptions,
  error,
  errorField,
  errorId,
}: ResourceFormBodyProps) {
  return (
    <>
      <ResourceFields
        form={form}
        isPlaceholder={isPlaceholder}
        disabled={disabled}
        disciplinesEnabled={disciplinesEnabled}
        disciplines={disciplines}
        projectOptions={projectOptions}
        errorField={errorField}
        errorId={errorId}
      />
      {isPerson && (
        <fieldset disabled={disabled} className="min-w-0">
          <ResourceAvailabilityFields form={form} errorField={errorField} errorId={errorId} />
        </fieldset>
      )}
      <FieldError id={errorId}>{error}</FieldError>
      <RequiredLegend />
    </>
  )
}

function buildResourceSubmitDraft(form: ResourceFormState): ResourceSubmitDraft {
  return {
    name: form.name,
    jobTitle: form.jobTitle,
    disciplineId: form.disciplineId,
    engagement: form.engagement,
    workingDays: form.workingDays,
    halfDays: form.halfDays,
    firstAvailableDate: form.firstAvailableDate,
    lastAvailableDate: form.lastAvailableDate,
    projectId: form.projectId,
  }
}

/** Add or edit a person or placeholder while preserving kind-specific capacity semantics. */
export function ResourceForm({
  resource,
  kind: kindProp,
  onClose,
  onPersonSaved,
}: ResourceFormProps) {
  const add = useStore((state) => state.addResource)
  const update = useStore((state) => state.updateResource)
  const data = useActiveScopedData()
  const raw = useScopedData()
  const kind = resource?.kind ?? kindProp ?? 'person'
  const isPlaceholder = kind === 'placeholder'
  const isPerson = kind === 'person'
  const form = useResourceFormState(resource)
  const { error, errorField, errorId, fail } = useFieldError()
  const disciplinesEnabled = useStore((state) =>
    hasDisciplinesEnabled(state.data, state.activeCompanyId)
  )
  const currentProjectId = resource?.projectId
  const activeLocale = useLocale()
  const projectOptions = useMemo(() => {
    void activeLocale
    return buildProjectOptions({
      projects: data.projects,
      clients: data.clients,
      rawProjects: raw.projects,
      rawClients: raw.clients,
      currentProjectId,
    })
  }, [activeLocale, data.projects, data.clients, raw.projects, raw.clients, currentProjectId])
  const draft = buildResourceSubmitDraft(form)
  const resources = useStore((state) => state.data.resources)
  const today = useStore((state) => state.planning.today)
  const [confirmPastEndDate, setConfirmPastEndDate] = useState(false)
  const { validate, submit, submitting } = useResourceSubmit({
    resource,
    kind,
    isPlaceholder,
    draft,
    resources,
    fail,
    onClose: () => {
      if (isPerson) onPersonSaved?.(form.engagement)
      onClose()
    },
    add,
    update,
    readActiveCompanyId: () => useStore.getState().activeCompanyId,
  })
  const runSubmit = () => {
    submit().catch((cause: unknown) => fail(null, resolveErrorMessage(cause)))
  }
  const handleSubmit = () => {
    if (submitting) return
    if (!validate()) return
    if (
      isPerson &&
      shouldConfirmPastEndDate({
        endDate: draft.lastAvailableDate.trim(),
        previousEndDate: resource ? (resource.lastAvailableDate ?? '') : undefined,
        today,
      })
    ) {
      setConfirmPastEndDate(true)
      return
    }
    runSubmit()
  }
  return (
    <>
      <FormDialog
        title={resolveFormTitle({ resource, isPlaceholder })}
        onClose={onClose}
        onSubmit={handleSubmit}
        pinFooter
        footer={<FormButtons onCancel={onClose} disabled={submitting} />}
      >
        <ResourceFormBody
          form={form}
          isPlaceholder={isPlaceholder}
          isPerson={isPerson}
          disabled={submitting}
          disciplinesEnabled={disciplinesEnabled}
          disciplines={data.disciplines}
          projectOptions={projectOptions}
          error={error}
          errorField={errorField}
          errorId={errorId}
        />
      </FormDialog>
      {confirmPastEndDate && (
        <PastEndDateConfirmDialog
          busy={submitting}
          onConfirm={() => {
            setConfirmPastEndDate(false)
            runSubmit()
          }}
          onCancel={() => setConfirmPastEndDate(false)}
        />
      )}
    </>
  )
}
