import { m } from '@/i18n'
import { Button } from '@/components/ui/button'
import { SettingsSection } from './SettingsSection'
import { CompanyAnonymiseSection } from './CompanyAnonymiseSection'
import { ExampleDataConfirmation } from './ExampleDataConfirmation'
import { useExampleData } from './useExampleData'

function ExampleDataSection({ exampleData }: { exampleData: ReturnType<typeof useExampleData> }) {
  return (
    <>
      <SettingsSection
        title={m.settings_example_data_heading()}
        help={m.settings_example_data_help()}
        testId="settings-example-data"
      >
        <div>
          <Button
            size="sm"
            variant="outline"
            disabled={exampleData.busy}
            data-testid="add-example-data"
            onClick={exampleData.requestAdd}
          >
            {m.settings_example_data_button()}
          </Button>
        </div>
      </SettingsSection>
      <ExampleDataConfirmation
        open={exampleData.confirmOpen}
        onOpenChange={exampleData.setConfirmOpen}
        busy={exampleData.busy}
        onConfirm={() => void exampleData.addExampleData()}
      />
    </>
  )
}

/** Exposes export, import, and local data controls allowed by the current mode. */
export function SettingsDataSection() {
  const exampleData = useExampleData()
  return (
    <>
      {exampleData.eligible && <ExampleDataSection exampleData={exampleData} />}
      <CompanyAnonymiseSection />
    </>
  )
}
