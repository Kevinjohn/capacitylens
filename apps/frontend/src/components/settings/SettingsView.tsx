import { SectionLinks } from '@/components/common/SectionLinks'
import { useEffect } from 'react'
import { m } from '@/i18n'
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

function useImportTarget(ready: boolean) {
  useEffect(() => {
    if (!ready) return
    const id = window.location.hash.slice(1)
    if (id !== importSectionId) return
    const section = document.getElementById(id)
    section?.scrollIntoView({ block: 'start' })
    section?.focus({ preventScroll: true })
  }, [ready])
}

function SettingsImportSection() {
  return (
    <SettingsSection
      id={importSectionId}
      title={m.settings_data_heading()}
      help={m.settings_data_description()}
      description={m.settings_company_data_scope()}
      collapsible
      defaultOpen={window.location.hash === `#${importSectionId}`}
    >
      <ImportExport />
    </SettingsSection>
  )
}

function SettingsBottomSections({ viewModel }: { viewModel: ViewModel }) {
  const { scheduling } = viewModel
  return (
    <>
      <SettingsImportSection />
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
  useImportTarget(viewModel.activeCompany !== null)
  if (!viewModel.activeCompany) return null
  const { scheduling, display } = viewModel
  return (
    <ListPage title={m.settings_title()} wide>
      <SectionLinks
        label={m.settings_sections_navigation()}
        sections={groups.map(({ id, label }) => ({ id, label: label() }))}
      />
      <div className="flex flex-col gap-6">
        <SettingsGroup title={companySetup.label()} id={companySetup.id}>
          <SettingsCompanySetupSections
            canEdit={viewModel.canEdit}
            canManageCapacityOverviewAccess={viewModel.canManageCapacityOverviewAccess}
            {...scheduling}
            workingDaysMinimumId={viewModel.workingDaysMinimumId}
            updateSetting={viewModel.updateSetting}
          />
        </SettingsGroup>
        <SettingsGroup title={features.label()} id={features.id}>
          <CompanyFeaturesSection
            canEdit={viewModel.canEdit}
            {...scheduling}
            updateSetting={viewModel.updateSetting}
          />
        </SettingsGroup>
        <SettingsGroup title={deviceDisplay.label()} id={deviceDisplay.id}>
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
        <SettingsGroup
          title={support.label()}
          id={support.id}
          description={m.settings_support_description()}
        >
          <SettingsDataSection />
          <SettingsBottomSections viewModel={viewModel} />
        </SettingsGroup>
      </div>
    </ListPage>
  )
}
