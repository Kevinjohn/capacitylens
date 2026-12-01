import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Separator } from './separator'

describe('Separator', () => {
  it('omits separator-only ARIA attributes from decorative rules', () => {
    const { container } = render(<Separator orientation="vertical" />)
    expect(screen.queryByRole('separator')).not.toBeInTheDocument()
    expect(container.firstElementChild).toHaveAttribute('data-orientation', 'vertical')
    expect(container.firstElementChild).not.toHaveAttribute('aria-orientation')
  })

  it('exposes orientation for a meaningful separator', () => {
    render(<Separator decorative={false} orientation="vertical" />)
    expect(screen.getByRole('separator')).toHaveAttribute('aria-orientation', 'vertical')
  })
})
