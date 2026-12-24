import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ServerConfig } from '@/hooks/useServerConfig'
import { AutomationSection } from './AutomationSection'

const mutateAsync = vi.fn()
const toast = vi.fn()

vi.mock('@/hooks/useServerConfig', () => ({
  useUpdateServerConfig: () => ({ mutateAsync, isPending: false }),
}))

vi.mock('@/hooks/useSystemInfo', () => ({
  useSystemInfo: () => ({ data: { scheduleTimezone: 'America/Sao_Paulo' } }),
}))

vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({ toast }),
}))

function makeConfig(restartSchedule: string | null): ServerConfig {
  return {
    id: 'server-1',
    name: 'Survival',
    type: 'vanilla',
    version: '1.21.11',
    loaderVersion: null,
    port: 25565,
    ramMinMb: 1024,
    ramMaxMb: 2048,
    jvmArgs: null,
    javaPath: null,
    autoStart: false,
    autoRestart: false,
    restartLimit: 3,
    restartSchedule,
    iconPath: null,
  }
}

describe('AutomationSection custom restart schedule', () => {
  beforeEach(() => {
    mutateAsync.mockReset().mockResolvedValue(undefined)
    toast.mockReset()
  })

  it('loads a saved non-preset expression into the custom input', () => {
    render(<AutomationSection serverId="server-1" config={makeConfig('*/30 * * * *')} />)

    const input = screen.getByLabelText('Custom cron expression') as HTMLInputElement
    expect(input.value).toBe('*/30 * * * *')
  })

  it('keeps the custom input mounted while typing and saves the expression', async () => {
    render(<AutomationSection serverId="server-1" config={makeConfig('*/30 * * * *')} />)

    fireEvent.change(screen.getByLabelText('Custom cron expression'), { target: { value: '15 3 * * 1' } })

    const input = screen.getByLabelText('Custom cron expression') as HTMLInputElement
    expect(input.value).toBe('15 3 * * 1')

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await vi.waitFor(() => expect(mutateAsync).toHaveBeenCalled())
    expect(mutateAsync.mock.calls[0][0]).toMatchObject({ restartSchedule: '15 3 * * 1' })
  })

  it('rejects an empty custom expression without saving', () => {
    render(<AutomationSection serverId="server-1" config={makeConfig('*/30 * * * *')} />)

    fireEvent.change(screen.getByLabelText('Custom cron expression'), { target: { value: '  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' }))
    expect(mutateAsync).not.toHaveBeenCalled()
  })

  it('does not render the custom input for a preset schedule', () => {
    render(<AutomationSection serverId="server-1" config={makeConfig('0 4 * * *')} />)

    expect(screen.queryByLabelText('Custom cron expression')).toBeNull()
  })

  it('shows the time zone schedules are evaluated in', () => {
    render(<AutomationSection serverId="server-1" config={makeConfig('0 4 * * *')} />)

    expect(screen.getByText(/Times are in America\/Sao_Paulo/)).toBeDefined()
  })

  it('rejects a restart limit above the backend maximum', () => {
    render(<AutomationSection serverId="server-1" config={makeConfig(null)} />)

    fireEvent.change(screen.getByLabelText(/Restart Attempt Limit/), { target: { value: '11' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Restart limit must be between 0 and 10' }))
    expect(mutateAsync).not.toHaveBeenCalled()
  })
})
