import { FileArchive, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { ImportDropZone } from '@/components/backups/ImportDropZone'
import { PluginIcon } from '@/components/plugins/PluginIcon'
import { ErrorState } from '@/components/shared/ErrorState'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useModpackSearch, useModpackVersions, useUploadModpack } from '@/hooks/useModpacks'
import { formatBytes, formatCompactNumber, formatServerType } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { ModpackSearchHit, ModpackUpload, ModpackVersion } from '@/types/modpack'

export type ModpackSelection =
  | { kind: 'modrinth'; pack: ModpackSearchHit; version: ModpackVersion }
  | { kind: 'upload'; upload: ModpackUpload; fileName: string }

type PickerMode = 'modrinth' | 'upload'

const SEARCH_DELAY_MS = 300

interface ModpackSourcePickerProps {
  selection: ModpackSelection | null
  onSelectionChange: (selection: ModpackSelection | null) => void
  disabled?: boolean
}

export function ModpackSourcePicker({ selection, onSelectionChange, disabled }: ModpackSourcePickerProps) {
  const [mode, setMode] = useState<PickerMode>(selection?.kind ?? 'modrinth')

  const switchMode = (nextMode: PickerMode) => {
    if (nextMode === mode) return
    setMode(nextMode)
    onSelectionChange(null)
  }

  return (
    <div className="flex flex-col gap-4">
      <fieldset className="inline-flex w-fit rounded-control border border-border-strong bg-well p-0.5">
        <legend className="sr-only">Where the modpack comes from</legend>
        {(
          [
            ['modrinth', 'Modrinth'],
            ['upload', 'Upload a .mrpack'],
          ] as const
        ).map(([value, label]) => (
          <label
            key={value}
            className={cn(
              'flex h-8 cursor-pointer items-center rounded-chip px-3 text-13 font-medium transition-colors duration-fast',
              'has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-text',
              mode === value ? 'bg-hover text-text' : 'text-muted hover:text-text',
              disabled && 'cursor-not-allowed',
            )}
          >
            <input
              type="radio"
              name="modpack-source"
              value={value}
              checked={mode === value}
              onChange={() => switchMode(value)}
              disabled={disabled}
              className="sr-only"
            />
            {label}
          </label>
        ))}
      </fieldset>

      {mode === 'modrinth' ? (
        <ModrinthPicker
          selection={selection?.kind === 'modrinth' ? selection : null}
          onSelectionChange={onSelectionChange}
          disabled={disabled}
        />
      ) : (
        <UploadPicker
          selection={selection?.kind === 'upload' ? selection : null}
          onSelectionChange={onSelectionChange}
          disabled={disabled}
        />
      )}
    </div>
  )
}

interface ModrinthPickerProps {
  selection: Extract<ModpackSelection, { kind: 'modrinth' }> | null
  onSelectionChange: (selection: ModpackSelection | null) => void
  disabled?: boolean
}

function ModrinthPicker({ selection, onSelectionChange, disabled }: ModrinthPickerProps) {
  const [pack, setPack] = useState<ModpackSearchHit | null>(selection?.pack ?? null)

  if (!pack) return <ModpackSearch onChoose={setPack} disabled={disabled} />

  return (
    <ChosenModpack
      pack={pack}
      version={selection?.version ?? null}
      onVersionChange={(version) => onSelectionChange({ kind: 'modrinth', pack, version })}
      onChangePack={() => {
        setPack(null)
        onSelectionChange(null)
      }}
      disabled={disabled}
    />
  )
}

function ModpackSearch({ onChoose, disabled }: { onChoose: (pack: ModpackSearchHit) => void; disabled?: boolean }) {
  const [query, setQuery] = useState('')
  const settledQuery = useDebouncedValue(query.trim(), SEARCH_DELAY_MS)
  const search = useModpackSearch(settledQuery, true)
  const hits = search.data?.pages.flatMap((page) => page.hits) ?? []

  return (
    <div className="flex flex-col gap-3">
      <Input
        type="search"
        leadingIcon={Search}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search Modrinth modpacks"
        aria-label="Search modpacks"
        disabled={disabled}
      />
      <div
        className="max-h-[26rem] overflow-y-auto overscroll-contain rounded-card border border-border bg-well"
        aria-busy={search.isFetching}
      >
        {search.isPending ? (
          <SearchSkeleton />
        ) : search.isError ? (
          <div className="p-3">
            <ErrorState
              title="Couldn’t search Modrinth"
              description={search.error.message}
              onRetry={() => search.refetch()}
              isRetrying={search.isRefetching}
            />
          </div>
        ) : hits.length === 0 ? (
          <p className="px-4 py-8 text-center text-14 text-muted">No modpack matches “{settledQuery}”.</p>
        ) : (
          <ul aria-label="Modpacks" className="flex flex-col">
            {hits.map((hit) => (
              <li key={hit.projectId} className="border-b border-border last:border-b-0">
                <button
                  type="button"
                  onClick={() => onChoose(hit)}
                  disabled={disabled}
                  aria-label={`Choose ${hit.title}`}
                  className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors duration-fast hover:bg-hover"
                >
                  <PluginIcon iconUrl={hit.iconUrl} size="lg" />
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex min-w-0 items-baseline gap-2">
                      <span className="truncate text-14 font-medium text-text">{hit.title}</span>
                      <span className="min-w-0 truncate text-12 text-faint">by {hit.author}</span>
                    </span>
                    <span className="line-clamp-2 text-13 text-muted">{hit.description}</span>
                    <span className="font-mono text-12 text-faint">
                      {hit.loaders.map(formatServerType).join(', ')} · {formatCompactNumber(hit.downloads)} downloads
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {search.hasNextPage && (
          <div className="flex justify-center border-t border-border py-2">
            <Button variant="ghost" onClick={() => search.fetchNextPage()} isLoading={search.isFetchingNextPage}>
              Show more
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

interface ChosenModpackProps {
  pack: ModpackSearchHit
  version: ModpackVersion | null
  onVersionChange: (version: ModpackVersion) => void
  onChangePack: () => void
  disabled?: boolean
}

function ChosenModpack({ pack, version, onVersionChange, onChangePack, disabled }: ChosenModpackProps) {
  const { data: versions, isLoading, isError, error } = useModpackVersions(pack.projectId)

  // The newest release, or the newest build when the pack has no release.
  useEffect(() => {
    if (version || !versions || versions.length === 0) return
    onVersionChange(versions.find((candidate) => candidate.versionType === 'release') ?? versions[0])
  }, [version, versions, onVersionChange])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3 rounded-card border border-border bg-well px-4 py-3">
        <PluginIcon iconUrl={pack.iconUrl} size="lg" />
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="truncate text-14 font-medium text-text">{pack.title}</p>
          <p className="truncate text-13 text-muted">by {pack.author}</p>
        </div>
        <Button variant="ghost" onClick={onChangePack} disabled={disabled}>
          Change
        </Button>
      </div>

      <Field
        label="Modpack version"
        htmlFor="modpack-version"
        hint={version ? versionSummary(version) : undefined}
        hintId="modpack-version-hint"
      >
        <Select
          value={version?.id}
          onValueChange={(id) => {
            const next = versions?.find((candidate) => candidate.id === id)
            if (next) onVersionChange(next)
          }}
          disabled={disabled || isLoading || isError}
        >
          <SelectTrigger id="modpack-version" aria-describedby="modpack-version-hint" isMono>
            <SelectValue
              placeholder={isLoading ? 'Loading…' : isError ? 'Could not load versions' : 'Select version'}
            />
          </SelectTrigger>
          <SelectContent>
            {(versions ?? []).map((candidate) => (
              <SelectItem key={candidate.id} value={candidate.id} isMono>
                {candidate.versionNumber}
                {candidate.versionType !== 'release' ? ` (${candidate.versionType})` : ''}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      {isError && <p className="text-13 text-bad">{error.message}</p>}
      {versions && versions.length === 0 && (
        <p className="text-13 text-muted">This modpack has no version on Fabric, Forge or NeoForge.</p>
      )}
    </div>
  )
}

function versionSummary(version: ModpackVersion): string {
  const parts = [version.loaders.map(formatServerType).join(', '), `Minecraft ${version.gameVersions[0] ?? '?'}`]
  if (version.sizeBytes) parts.push(`${formatBytes(version.sizeBytes)} download`)
  return parts.join(' · ')
}

interface UploadPickerProps {
  selection: Extract<ModpackSelection, { kind: 'upload' }> | null
  onSelectionChange: (selection: ModpackSelection | null) => void
  disabled?: boolean
}

function UploadPicker({ selection, onSelectionChange, disabled }: UploadPickerProps) {
  const uploadModpack = useUploadModpack()
  const [upload, setUpload] = useState<{ fileName: string; progress: number } | null>(null)

  const send = async (file: File) => {
    setUpload({ fileName: file.name, progress: 0 })
    try {
      const result = await uploadModpack.mutateAsync({
        file,
        onProgress: (progress) => setUpload({ fileName: file.name, progress }),
      })
      onSelectionChange({ kind: 'upload', upload: result, fileName: file.name })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Upload failed')
    } finally {
      setUpload(null)
    }
  }

  if (upload) {
    return (
      <div className="flex flex-col gap-3" aria-live="polite">
        <div className="flex items-center gap-3 rounded-card border border-border bg-well px-4 py-3">
          <Icon glyph={FileArchive} className="text-muted" />
          <p className="min-w-0 truncate font-mono text-13 text-text">{upload.fileName}</p>
        </div>
        <Progress value={upload.progress} label="Upload progress" />
        <p className="text-13 text-muted">
          {upload.progress < 100 ? `Uploading… ${upload.progress}%` : 'Reading the modpack…'}
        </p>
      </div>
    )
  }

  if (!selection) {
    return <ImportDropZone fileKind="modpack" onFileSelected={send} uploadProgress={null} disabled={disabled} />
  }

  const { upload: pack } = selection

  return (
    <div className="flex items-center gap-3 rounded-card border border-border bg-well px-4 py-3">
      <Icon glyph={FileArchive} className="text-muted" />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="truncate text-14 font-medium text-text">
          {pack.name ?? selection.fileName}
          {pack.versionNumber && <span className="ml-2 font-mono text-13 text-muted">{pack.versionNumber}</span>}
        </p>
        <p className="font-mono text-12 text-muted">
          {formatServerType(pack.loader)} {pack.loaderVersion} · Minecraft {pack.minecraftVersion} · {pack.fileCount}{' '}
          files · {formatBytes(pack.sizeBytes)}
        </p>
      </div>
      <Button variant="ghost" onClick={() => onSelectionChange(null)} disabled={disabled}>
        Replace
      </Button>
    </div>
  )
}

function SearchSkeleton() {
  return (
    <div role="status" aria-label="Searching Modrinth" className="flex flex-col">
      {['first', 'second', 'third'].map((key) => (
        <div key={key} className="flex items-start gap-3 border-b border-border px-4 py-3 last:border-b-0">
          <Skeleton className="size-10 rounded-control" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3 w-28" />
          </div>
        </div>
      ))}
    </div>
  )
}
