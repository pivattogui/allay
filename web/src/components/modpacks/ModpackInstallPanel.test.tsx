import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useWebSocketStore } from '@/stores'
import type { Server } from '@/types/server'
import { ModpackInstallPanel } from './ModpackInstallPanel'

const retryInstall = vi.fn()

vi.mock('@/hooks/useWebSocket', () => ({ useWebSocket: () => ({ connected: true }) }))

vi.mock('@/hooks/useModpacks', () => ({
  useRetryInstall: () => ({ mutate: retryInstall, isPending: false }),
}))

vi.mock('@/hooks/useServerLifecycle', () => ({
  useServerLifecycle: () => ({ remove: vi.fn(), isDeleting: false }),
}))

function modpackServer(install: Server['install']): Server {
  return {
    id: 'srv-1',
    name: 'Modded',
    type: 'neoforge',
    version: '1.21.1',
    loaderVersion: null,
    port: 25570,
    ramMinMb: 2048,
    ramMaxMb: 6144,
    install,
    modpack: {
      source: 'modrinth',
      name: 'Cobblemon',
      versionNumber: '1.6',
      projectId: 'pack',
      slug: 'cobblemon',
      iconUrl: null,
    },
    status: { state: 'stopped' },
  }
}

function renderPanel(server: Server) {
  return render(
    <MemoryRouter>
      <ModpackInstallPanel server={server} />
    </MemoryRouter>,
  )
}

describe('ModpackInstallPanel', () => {
  beforeEach(() => {
    retryInstall.mockReset()
    useWebSocketStore.setState({ installProgress: {} })
  })

  it('walks through the install steps as progress arrives', () => {
    useWebSocketStore.setState({
      installProgress: {
        'srv-1': { state: 'installing', phase: 'files', message: null, done: 3, total: 12, error: null },
      },
    })
    renderPanel(modpackServer({ state: 'installing', error: null }))

    expect(screen.getByRole('heading', { name: 'Installing Cobblemon 1.6' })).toBeInTheDocument()
    const steps = within(screen.getByRole('list', { name: 'Install steps' })).getAllByRole('listitem')
    expect(steps[0]).toHaveTextContent('Download the modpack (done)')
    expect(steps[1]).toHaveAttribute('aria-current', 'step')
    expect(steps[1]).toHaveTextContent('3 of 12 files')
    expect(steps[2]).not.toHaveTextContent('(done)')
    expect(steps[3]).toHaveTextContent('Install NeoForge')
    expect(screen.getByRole('progressbar', { name: 'Mods downloaded' })).toHaveAttribute('aria-valuenow', '25')
  })

  it('starts on the first step before any progress arrives', () => {
    renderPanel(modpackServer({ state: 'installing', error: null }))

    const steps = within(screen.getByRole('list', { name: 'Install steps' })).getAllByRole('listitem')
    expect(steps[0]).toHaveAttribute('aria-current', 'step')
  })

  it('shows why a failed install stopped and retries it', () => {
    renderPanel(modpackServer({ state: 'failed', error: 'The installer exited with status 1:\nNo space left' }))

    expect(screen.getByRole('heading', { name: 'Cobblemon 1.6 did not install' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('No space left')

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retryInstall).toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Delete server' })).toBeInTheDocument()
  })
})
