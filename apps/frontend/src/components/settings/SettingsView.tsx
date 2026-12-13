import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router'
import { m } from '@/i18n'
import { SectionNav } from '@/components/common/SectionNav'
import { ListPage } from '@/components/common/ui'
import { ImportExport } from '@/components/ImportExport'
import { SettingsCompanyOptions } from './SettingsCompanySections'
import { SettingsAppearanceSection } from './SettingsAppearanceSection'
import { SettingsDataSection } from './SettingsDataSection'
import {
  CompanyFeaturesSection,
  ScheduleViewSection,
  SettingsCompanySetupSections,
} from './SettingsSchedulingSection'
import { SettingsGroup } from './SettingsGroup'
import { SettingsSection } from './SettingsSection'
import { useSettingsViewModel } from './useSettingsViewModel'

type ViewModel = ReturnType<typeof useSettingsViewModel>

const companySetup = { id: 'getting-started-settings', label: m.settings_company_setup_heading }
const features = { id: 'scheduling-features', label: m.settings_features_heading }
const deviceDisplay = { id: 'my-display', label: m.settings_display_heading }
const support = { id: 'data-and-support', label: m.settings_support_heading }
const groups = [companySetup, features, deviceDisplay, support]
const importSectionId = 'getting-started-import'

function selectedSection(hash: string): string {
  const target = hash.slice(1)
  if (target === importSectionId) return support.id
  if (target === 'getting-started-settings') return companySetup.id
  return groups.find((group) => group.id === target)?.id ?? companySetup.id
}

function useImportTarget(ready: boolean, selected: string, hash: string) {
  useEffect(() => {
    if (!ready || selected !== support.id) return
    const id = hash.slice(1)
    if (id !== importSectionId) return
    const section = document.getElementById(id)
    section?.scrollIntoView({ block: 'start' })
    section?.focus({ preventScroll: true })
  }, [hash, ready, selected])
}

function useSelectedSectionFocus(hash: string, selected: string) {
  const previousSelection = useRef<string | null>(null)
  useEffect(() => {
    const initial = previousSelection.current === null
    previousSelection.current = selected
    if (hash === `#${importSectionId}` || (initial && hash === '')) return
    const section = document.getElementById(selected)
    section?.focus({ preventScroll: true })
  }, [hash, selected])
}

function SettingsImportSection({ open }: { open: boolean }) {
  return (
    <SettingsSection
      id={importSectionId}
      title={m.settings_data_heading()}
      help={m.settings_data_description()}
      description={m.settings_company_data_scope()}
      collapsible
      defaultOpen={open}
    >
      <ImportExport />
    </SettingsSection>
  )
}

function SettingsBottomSections({
  viewModel,
  importOpen,
}: {
  viewModel: ViewModel
  importOpen: boolean
}) {
  const { scheduling } = viewModel
  return (
    <>
      <SettingsImportSection open={importOpen} />
      {viewModel.activeCompany && (
        <SettingsCompanyOptions
          key={viewModel.activeCompany.id}
          companyName={viewModel.activeCompany.name}
          weekStartsOn={scheduling.weekStartsOn}
          timezone={scheduling.timezone}
          canEdit={viewModel.canEdit}
          updateSetting={viewModel.updateSetting}
        />
      )}
    </>
  )
}

/** Coordinates company, scheduling, data, and security settings for the current role. */
export function SettingsView() {
  const viewModel = useSettingsViewModel()
  const { hash, search } = useLocation()
  const selected = selectedSection(hash)
  useImportTarget(viewModel.activeCompany !== null, selected, hash)
  useSelectedSectionFocus(hash, selected)
  if (!viewModel.activeCompany) return null
  const { scheduling, display } = viewModel
  return (
    <ListPage title={m.settings_title()} wide>
      <div className="mb-5">
        <SectionNav
          label={m.settings_sections_navigation()}
          value={selected}
          search={search}
          options={groups.map(({ id, label }) => ({ value: id, label: label() }))}
        />
      </div>
      <div className="flex flex-col gap-6">
        <div hidden={selected !== companySetup.id}>
          <SettingsGroup
            title={companySetup.label()}
            id={companySetup.id}
            description={m.settings_scope_company()}
          >
            <SettingsCompanySetupSections
              canEdit={viewModel.canEdit}
              canManageCapacityOverviewAccess={viewModel.canManageCapacityOverviewAccess}
              {...scheduling}
              workingDaysMinimumId={viewModel.workingDaysMinimumId}
              updateSetting={viewModel.updateSetting}
            />
          </SettingsGroup>
        </div>
        <div hidden={selected !== features.id}>
          <SettingsGroup
            title={features.label()}
            id={features.id}
            description={m.settings_scope_company()}
          >
            <CompanyFeaturesSection
              canEdit={viewModel.canEdit}
              {...scheduling}
              updateSetting={viewModel.updateSetting}
            />
          </SettingsGroup>
        </div>
        <div hidden={selected !== deviceDisplay.id}>
          <SettingsGroup
            title={deviceDisplay.label()}
            id={deviceDisplay.id}
            description={m.settings_scope_personal()}
          >
            <ScheduleViewSection
              minimiseWeekends={display.minimiseWeekends}
              setMinimiseWeekends={display.setMinimiseWeekends}
            />
            <SettingsAppearanceSection
              barLabelPrefs={display.barLabelPrefs}
              setBarLabelPref={display.setBarLabelPref}
              utilisationPrefs={display.utilisationPrefs}
              setUtilisationPref={display.setUtilisationPref}
              theme={display.theme}
              setTheme={display.setTheme}
              disciplinesEnabled={scheduling.disciplinesEnabled}
            />
          </SettingsGroup>
        </div>
        <div hidden={selected !== support.id}>
          <SettingsGroup
            title={support.label()}
            id={support.id}
            description={m.settings_scope_role_based()}
          >
            <SettingsBottomSections
              viewModel={viewModel}
              importOpen={hash === `#${importSectionId}`}
            />
            <SettingsDataSection />
          </SettingsGroup>
        </div>
      </div>
    </ListPage>
  )
}
