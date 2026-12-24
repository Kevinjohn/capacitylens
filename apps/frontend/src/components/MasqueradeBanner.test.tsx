import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as companyTransition from '@/auth/companyTransition'
import { masqueradeModel } from '@/auth/masqueradeModelInstance'
import { m } from '@/i18n'
import { MasqueradeBanner } from './MasqueradeBanner'

describe('MasqueradeBanner', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('disables the End now button while ending and re-enables it if ending fails', async () => {
    let resolveEnd!: (ended: boolean) => void
    const endMasquerade = vi.spyOn(masqueradeModel, 'end').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveEnd = resolve
        })
    )

    render(
      <MasqueradeBanner
        banner={{
          label: m.app_masquerading_as({ name: 'Selina Kyle' }),
          deadline: '2999-09-01T10:15:00.000Z',
          endLabel: m.app_masquerade_end_now(),
        }}
      />
    )

    const button = screen.getByRole('button', { name: 'End now' })
    expect(button).toBeEnabled()

    fireEvent.click(button)
    expect(button).toBeDisabled()
    expect(endMasquerade).toHaveBeenCalledExactlyOnceWith('explicit')

    await act(async () => {
      resolveEnd(false)
    })
    expect(button).toBeEnabled()
  })

  it('retries expiry reconciliation with backoff when reconciliation fails or clock is ahead', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-09-01T10:15:05.000Z'))
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const reconcile = vi
      .spyOn(companyTransition, 'reconcileMasqueradeStatus')
      .mockRejectedValueOnce(new Error('transient offline'))
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(undefined)

    render(
      <MasqueradeBanner
        banner={{
          label: m.app_masquerading_as({ name: 'Selina Kyle' }),
          deadline: '2026-09-01T10:15:00.000Z',
          endLabel: m.app_masquerade_end_now(),
        }}
      />
    )

    expect(reconcile).toHaveBeenCalledTimes(1)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000)
    })
    expect(reconcile).toHaveBeenCalledTimes(2)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000)
    })
    expect(reconcile).toHaveBeenCalledTimes(3)
    expect(warn).toHaveBeenCalledOnce()
  })
})
