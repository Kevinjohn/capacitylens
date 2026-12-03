import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { SCOPED_KEYS } from '@capacitylens/shared/types/entities'
import type { ImportPreviewSummary } from '@/data/companyDataRequests'
import { ImportPreview } from './ImportPreview'

const counts = {
  ...(Object.fromEntries(SCOPED_KEYS.map((key) => [key, 0])) as ImportPreviewSummary['counts']),
  resources: 3,
  allocations: 4,
}
const preview: ImportPreviewSummary = {
  baseRevision: 7,
  documentDigest: '0'.repeat(64),
  imported: 7,
  changed: true,
  companyName: 'Wayne Enterprises',
  counts,
}

describe('Beta import preview', () => {
  it('shows the server summary, what replacement means and that nothing has changed yet', () => {
    render(<ImportPreview fileName="transfer.json" preview={preview} error={null} />)
    expect(screen.getByRole('status')).toHaveTextContent('7 planning records for Wayne Enterprises')
    expect(screen.getByTestId('import-replacement-summary')).toHaveTextContent(
      /^Import transfer\.json — this replaces this company’s data with .+\. This cannot be undone\.$/
    )
    expect(screen.getByText(/No data has changed/)).toBeVisible()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('shows the server refusal without describing a replacement', () => {
    render(
      <ImportPreview
        fileName="transfer.json"
        preview={null}
        error="completeness: only full exports can be imported"
      />
    )
    expect(screen.getByRole('alert')).toHaveTextContent(
      'completeness: only full exports can be imported'
    )
    expect(screen.queryByTestId('import-replacement-summary')).toBeNull()
  })

  it('waits for the server reply before describing a replacement', () => {
    render(<ImportPreview fileName="transfer.json" preview={null} error={null} />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading…')
    expect(screen.queryByTestId('import-replacement-summary')).toBeNull()
  })
})
