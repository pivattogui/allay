import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ModpackSearchHit, ModpackUpload, ModpackVersion } from '@/types/modpack'
import { type ModpackSelection, ModpackSourcePicker } from './ModpackSourcePicker'

const uploadModpack = vi.fn()

const cobblemon: ModpackSearchHit = {
  projectId: 'pack',
  slug: 'cobblemon',
  title: 'Cobblemon',
  description: 'Pokémon-style adventures',
  author: 'cobblemon',
  iconUrl: null,
  downloads: 2_500_000,
  loaders: ['fabric'],
}

const release: ModpackVersion = {
  id: 'v1',
  name: '1.6',
  versionNumber: '1.6',
  versionType: 'release',
  gameVersions: ['1.21.1'],
  loaders: ['fabric'],
  publishedAt: '2026-01-01T00:00:00Z',
  sizeBytes: 100_000_000,
}

const beta: ModpackVersion = { ...release, id: 'v2', versionNumber: '1.7-beta', versionType: 'beta' }

vi.mock('@/hooks/useModpacks', () => ({
  useModpackSearch: () => ({
    data: { pages: [{ hits: [cobblemon], total: 1, offset: 0 }] },
    isPending: false,
    isError: false,
    isFetching: false,
    hasNextPage: false,
  }),
  useModpackVersions: (projectId: string | null) => ({
    data: projectId ? [beta, release] : undefined,
    isLoading: false,
    isError: false,
  }),
  useUploadModpack: () => ({ mutateAsync: uploadModpack }),
}))

function Harness({ onChange }: { onChange: (selection: ModpackSelection | null) => void }) {
  const [selection, setSelection] = useState<ModpackSelection | null>(null)
  return (
    <ModpackSourcePicker
      selection={selection}
      onSelectionChange={(next) => {
        setSelection(next)
        onChange(next)
      }}
    />
  )
}

describe('ModpackSourcePicker', () => {
  beforeEach(() => uploadModpack.mockReset())

  it('picks the newest release of the chosen modpack', async () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)

    fireEvent.click(screen.getByRole('button', { name: 'Choose Cobblemon' }))

    await waitFor(() =>
      expect(onChange).toHaveBeenLastCalledWith({ kind: 'modrinth', pack: cobblemon, version: release }),
    )
    expect(screen.getByText('Fabric · Minecraft 1.21.1 · 95.4 MB download')).toBeInTheDocument()
  })

  it('reads an uploaded .mrpack and clears the choice when switching back', async () => {
    const upload: ModpackUpload = {
      importId: 'import-1',
      name: 'Homebrew',
      versionNumber: '0.1',
      minecraftVersion: '1.20.1',
      loader: 'forge',
      loaderVersion: '47.2.0',
      fileCount: 120,
      sizeBytes: 2048,
    }
    uploadModpack.mockResolvedValue(upload)
    const onChange = vi.fn()
    const { container } = render(<Harness onChange={onChange} />)

    fireEvent.click(screen.getByRole('radio', { name: 'Upload a .mrpack' }))
    const input = container.querySelector('input[type="file"]') as HTMLInputElement
    const file = new File(['pack'], 'homebrew.mrpack')
    await act(async () => {
      fireEvent.change(input, { target: { files: [file] } })
    })

    await waitFor(() =>
      expect(onChange).toHaveBeenLastCalledWith({ kind: 'upload', upload, fileName: 'homebrew.mrpack' }),
    )
    expect(screen.getByText(/Forge 47.2.0 · Minecraft 1.20.1 · 120 files/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('radio', { name: 'Modrinth' }))
    expect(onChange).toHaveBeenLastCalledWith(null)
  })
})
