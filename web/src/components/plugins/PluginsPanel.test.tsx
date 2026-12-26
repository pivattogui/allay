import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { InstalledPlugin, PluginList, PluginSearchHit } from '@/types/plugin'
import type { ServerStatus } from '@/types/server'
import { PluginsPanel } from './PluginsPanel'

const installPlugin = vi.fn()
const updatePlugin = vi.fn()
const setPluginEnabled = vi.fn()
const removePlugin = vi.fn()
const restartServer = vi.fn()
const toastSuccess = vi.fn()
const toastError = vi.fn()

let pluginList: PluginList
let searchHits: PluginSearchHit[]

vi.mock('@/hooks/usePlugins', () => ({
  usePlugins: () => ({ data: pluginList, isLoading: false, isError: false }),
  usePluginSearch: () => ({ data: searchHits, isPending: false, isError: false, isFetching: false }),
  useInstallPlugin: () => ({ mutateAsync: installPlugin }),
  useUpdatePlugin: () => ({ mutateAsync: updatePlugin }),
  useSetPluginEnabled: () => ({ mutateAsync: setPluginEnabled }),
  useRemovePlugin: () => ({ mutateAsync: removePlugin }),
}))

vi.mock('@/hooks/useServerActions', () => ({
  useRestartServer: () => ({ mutate: restartServer, isPending: false }),
}))

vi.mock('sonner', () => ({
  toast: { success: (message: string) => toastSuccess(message), error: (message: string) => toastError(message) },
}))

const luckPerms: InstalledPlugin = {
  filename: 'LuckPerms-5.5.0.jar',
  enabled: true,
  sizeBytes: 1_500_000,
  name: 'LuckPerms',
  version: '5.5.0',
  project: { id: 'lp', slug: 'luckperms', title: 'LuckPerms', iconUrl: null },
  update: { versionId: 'lp-new', versionNumber: '5.5.95' },
}

const homemade: InstalledPlugin = {
  filename: 'Homemade.jar.disabled',
  enabled: false,
  sizeBytes: 2_000,
  name: 'Homemade',
  version: null,
  project: null,
  update: null,
}

function renderPanel(serverState: ServerStatus['state'] = 'stopped') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <PluginsPanel serverId="server-1" serverVersion="1.21.4" serverState={serverState} />
      </TooltipProvider>
    </QueryClientProvider>,
  )
}

describe('PluginsPanel', () => {
  beforeEach(() => {
    pluginList = { plugins: [luckPerms, homemade], catalogAvailable: true }
    searchHits = []
    for (const mock of [installPlugin, updatePlugin, setPluginEnabled, removePlugin, restartServer]) mock.mockReset()
    toastSuccess.mockReset()
    toastError.mockReset()
  })

  it('lists each jar with its version and where it came from', () => {
    renderPanel()

    const rows = screen.getAllByRole('row').slice(1)
    expect(within(rows[0]).getByText('LuckPerms')).toBeInTheDocument()
    expect(within(rows[0]).getByText('5.5.0')).toBeInTheDocument()
    expect(rows[0]).toHaveTextContent('Update available: 5.5.95')
    expect(within(rows[0]).getByText('Modrinth')).toBeInTheDocument()
    expect(within(rows[1]).getByText('Uploaded')).toBeInTheDocument()
    expect(within(rows[1]).getByText('—')).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Enable Homemade' })).not.toBeChecked()
  })

  it('updates a plugin to the newer version Modrinth offers', async () => {
    updatePlugin.mockResolvedValue({ installed: ['LuckPerms-5.5.95.jar'], needsRestart: false })
    renderPanel()

    fireEvent.click(screen.getByRole('button', { name: 'Update LuckPerms to 5.5.95' }))

    await vi.waitFor(() => expect(updatePlugin).toHaveBeenCalledWith('LuckPerms-5.5.0.jar'))
    await vi.waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Updated LuckPerms to 5.5.95'))
  })

  it('enables a disabled plugin and offers a restart while the server runs', async () => {
    setPluginEnabled.mockResolvedValue({ filename: 'Homemade.jar', needsRestart: true })
    renderPanel('running')

    fireEvent.click(screen.getByRole('switch', { name: 'Enable Homemade' }))

    await vi.waitFor(() =>
      expect(setPluginEnabled).toHaveBeenCalledWith({ filename: 'Homemade.jar.disabled', enabled: true }),
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Restart now' }))
    expect(restartServer).toHaveBeenCalledWith('server-1', expect.anything())
  })

  it('removes a plugin only after confirmation', async () => {
    const user = userEvent.setup()
    removePlugin.mockResolvedValue({ needsRestart: false })
    renderPanel()

    await user.click(screen.getByRole('button', { name: 'More actions for LuckPerms' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Remove' }))
    expect(removePlugin).not.toHaveBeenCalled()

    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove' }))
    await vi.waitFor(() => expect(removePlugin).toHaveBeenCalledWith('LuckPerms-5.5.0.jar'))
  })

  it('installs from the catalogue and marks what is already installed', async () => {
    pluginList = { plugins: [luckPerms], catalogAvailable: true }
    searchHits = [
      {
        projectId: 'lp',
        slug: 'luckperms',
        title: 'LuckPerms',
        description: 'Permissions',
        author: 'lucko',
        iconUrl: null,
        downloads: 3_340_640,
      },
      {
        projectId: 'ess',
        slug: 'essentialsx',
        title: 'EssentialsX',
        description: 'Essentials',
        author: 'EssentialsX',
        iconUrl: null,
        downloads: 950,
      },
    ]
    installPlugin.mockResolvedValue({ installed: ['EssentialsX.jar', 'Vault.jar'], needsRestart: false })
    renderPanel()

    fireEvent.click(screen.getByRole('button', { name: 'Add plugins' }))
    const results = within(await screen.findByRole('list', { name: 'Search results' }))

    expect(results.getByText('Installed')).toBeInTheDocument()
    expect(results.getByText('3.3M downloads')).toBeInTheDocument()
    fireEvent.click(results.getByRole('button', { name: 'Install EssentialsX' }))

    await vi.waitFor(() => expect(installPlugin).toHaveBeenCalledWith('ess'))
    await vi.waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Installed EssentialsX and 1 plugin it needs'))
  })

  it('says when updates cannot be checked', () => {
    pluginList = { plugins: [homemade], catalogAvailable: false }
    renderPanel()

    expect(screen.getByText('Modrinth could not be reached, so updates are not checked right now.')).toBeInTheDocument()
  })

  it('invites adding the first plugin', () => {
    pluginList = { plugins: [], catalogAvailable: true }
    renderPanel()

    expect(screen.getByRole('heading', { name: 'No plugins yet' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Upload .jar' })).toBeInTheDocument()
  })
})
