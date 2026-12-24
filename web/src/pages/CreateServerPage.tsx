import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { AdvancedSettings } from '@/components/create-server/AdvancedSettings'
import { type ArchivePreset, ArchiveSourcePicker } from '@/components/create-server/ArchiveSourcePicker'
import { BackupSourcePicker } from '@/components/create-server/BackupSourcePicker'
import { GameplayFields } from '@/components/create-server/GameplayFields'
import { type ModpackSelection, ModpackSourcePicker } from '@/components/create-server/ModpackSourcePicker'
import { WorldGenerationFields } from '@/components/create-server/WorldGenerationFields'
import { Page, PageHeader, pageGutter } from '@/components/layout/Page'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Field, Label } from '@/components/ui/label'
import { RadioCard } from '@/components/ui/radio-card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useCompletedBackups } from '@/hooks/useBackups'
import { useAnalyzeImportForNewServer } from '@/hooks/useImport'
import { useMinecraftVersions } from '@/hooks/useMinecraftVersions'
import { useCreateServer } from '@/hooks/useServerActions'
import { useServers } from '@/hooks/useServers'
import { maxServerRamMb, SERVER_RAM_LIMIT_MB } from '@/hooks/useSystemInfo'
import { fetchSystemInfo, fetchSystemServerTypes, type ImportAnalysis, type ServerSource, startServer } from '@/lib/api'
import { formatServerType, gigabytes } from '@/lib/format'
import {
  DEFAULT_WORLD_GENERATION,
  defaultGameplay,
  type GameplaySettings,
  gameplayError,
  toInitialProperties,
} from '@/lib/initialProperties'
import { isDowngrade } from '@/lib/minecraftVersion'
import { serverPath } from '@/lib/serverRoutes'
import { cn } from '@/lib/utils'
import type { SourceBackup } from '@/types/server'

interface ServerType {
  id: string
  name: string
}

// One card for both modpack sources; the picker chooses Modrinth or an upload.
type SourceKind = 'blank' | 'backup' | 'import' | 'modpack'

interface ArchiveUpload {
  fileName: string | null
  progress: number | null
  analysis: ImportAnalysis | null
}

// The API lists types by id and name only; the one-line pitch is UI copy.
const serverTypeDescriptions: Record<string, string> = {
  paper: 'Runs plugins, tuned for performance',
  vanilla: 'The official server, unmodified',
}

const sourceOptions: { value: SourceKind; title: string; description: string }[] = [
  { value: 'blank', title: 'New world', description: 'Generated on the first start' },
  { value: 'backup', title: 'From a backup', description: 'Restore an Allay backup' },
  { value: 'import', title: 'Upload an archive', description: 'A .zip or .tar.gz from another host' },
  { value: 'modpack', title: 'Modpack', description: 'From Modrinth or a .mrpack file' },
]

// Suggested once a modpack is chosen: a modded server needs more memory than the Vanilla and Paper defaults.
const MODPACK_RAM_MIN_MB = 2048
const MODPACK_RAM_MAX_MB = 6144

const NAME_MAX_LENGTH = 50
const EMPTY_UPLOAD: ArchiveUpload = { fileName: null, progress: null, analysis: null }

export function CreateServerPage() {
  const navigate = useNavigate()
  const createServerMutation = useCreateServer()
  const analyzeArchiveMutation = useAnalyzeImportForNewServer()
  const { data: existingServers } = useServers()

  const [name, setName] = useState('')
  const [type, setType] = useState('')
  const [pickedVersion, setPickedVersion] = useState('')
  const [port, setPort] = useState('25565')
  const [ramMin, setRamMin] = useState('1024')
  const [ramMax, setRamMax] = useState('2048')

  const [sourceKind, setSourceKind] = useState<SourceKind>('blank')
  const [sourceBackup, setSourceBackup] = useState<SourceBackup | null>(null)
  const [archiveUpload, setArchiveUpload] = useState<ArchiveUpload>(EMPTY_UPLOAD)
  const [archivePreset, setArchivePreset] = useState<ArchivePreset>('all-except-jars')
  const [modpackSelection, setModpackSelection] = useState<ModpackSelection | null>(null)
  const [hasEditedRam, setHasEditedRam] = useState(false)

  const [worldGeneration, setWorldGeneration] = useState(DEFAULT_WORLD_GENERATION)
  const [gameplay, setGameplay] = useState<GameplaySettings>(() => defaultGameplay(''))
  // null follows the chosen version's default, which changed in 26.3.
  const [whiteListChoice, setWhiteListChoice] = useState<boolean | null>(null)

  const [portRange, setPortRange] = useState({ min: 25565, max: 25575 })
  const [ramLimit, setRamLimit] = useState(SERVER_RAM_LIMIT_MB)
  const [isEulaAccepted, setIsEulaAccepted] = useState(false)
  const [isDowngradeConfirmed, setIsDowngradeConfirmed] = useState(false)
  const [shouldStartAfterCreate, setShouldStartAfterCreate] = useState(true)

  const [serverTypes, setServerTypes] = useState<ServerType[]>([])
  const [loadingTypes, setLoadingTypes] = useState(true)
  const [hasPortSuggestion, setHasPortSuggestion] = useState(false)
  const [isSystemInfoLoaded, setIsSystemInfoLoaded] = useState(false)
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false)

  const formRef = useRef<HTMLFormElement>(null)
  const advancedPanelRef = useRef<HTMLDivElement>(null)

  const loading = createServerMutation.isPending
  const isUploading = archiveUpload.progress !== null
  const isModpack = sourceKind === 'modpack'

  const { data: availableVersions = [], isLoading: loadingVersions } = useMinecraftVersions(type)
  const version = pickedVersion || availableVersions[0] || ''

  const { data: completedBackups, isLoading: loadingBackups } = useCompletedBackups(sourceKind === 'backup')

  const sourceVersion = sourceKind === 'backup' ? sourceBackup?.serverVersion : null
  const isOlderThanSource = !!sourceVersion && !!version && isDowngrade(sourceVersion, version)
  const effectiveGameplay = { ...gameplay, whiteList: whiteListChoice ?? defaultGameplay(version).whiteList }

  const selectType = (nextType: string) => {
    setType(nextType)
    setPickedVersion('')
  }

  const selectSourceKind = (nextKind: string) => {
    setSourceKind(nextKind as SourceKind)
    setIsDowngradeConfirmed(false)
  }

  const selectBackup = (backup: SourceBackup) => {
    setSourceBackup(backup)
    setIsDowngradeConfirmed(false)
    if (backup.serverType && serverTypes.some((serverType) => serverType.id === backup.serverType)) {
      setType(backup.serverType)
      setPickedVersion(backup.serverVersion ?? '')
    }
    if (!name.trim()) setName(`${backup.serverName} copy`.slice(0, NAME_MAX_LENGTH))
  }

  const uploadArchive = async (file: File) => {
    setArchiveUpload({ fileName: file.name, progress: 0, analysis: null })
    try {
      const analysis = await analyzeArchiveMutation.mutateAsync({
        file,
        onProgress: (progress) => setArchiveUpload((current) => ({ ...current, progress })),
      })
      setArchiveUpload({ fileName: file.name, progress: null, analysis })
      setArchivePreset(analysis.suggestedPreset ?? 'all-except-jars')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Upload failed')
      setArchiveUpload(EMPTY_UPLOAD)
    }
  }

  const selectModpack = (selection: ModpackSelection | null) => {
    setModpackSelection(selection)
    if (!selection) return
    const packName = selection.kind === 'modrinth' ? selection.pack.title : selection.upload.name
    if (!name.trim() && packName) setName(packName.slice(0, NAME_MAX_LENGTH))
    if (!hasEditedRam) {
      setRamMin(String(Math.min(MODPACK_RAM_MIN_MB, ramLimit)))
      setRamMax(String(Math.min(MODPACK_RAM_MAX_MB, ramLimit)))
    }
  }

  const changeGameplay = (next: GameplaySettings) => {
    if (next.whiteList !== effectiveGameplay.whiteList) setWhiteListChoice(next.whiteList)
    setGameplay(next)
  }

  // A field failing native validation inside the collapsed panel cannot be focused,
  // so the browser would block the submit without saying why. `invalid` does not
  // bubble, hence the capture listener; flushSync shows the panel before the browser
  // reports the field.
  useEffect(() => {
    const form = formRef.current
    if (!form) return
    const revealInvalidAdvancedField = (event: Event) => {
      if (advancedPanelRef.current?.contains(event.target as Node)) flushSync(() => setIsAdvancedOpen(true))
    }
    form.addEventListener('invalid', revealInvalidAdvancedField, true)
    return () => form.removeEventListener('invalid', revealInvalidAdvancedField, true)
  }, [])

  useEffect(() => {
    const loadSystemInfo = async () => {
      try {
        const data = await fetchSystemInfo()
        if (data.portRange) setPortRange(data.portRange)
        setRamLimit(maxServerRamMb(data.totalRamMb))
      } catch (_err) {
      } finally {
        setIsSystemInfoLoaded(true)
      }
    }
    loadSystemInfo()
  }, [])

  // Suggest the first port in the range that no server uses yet.
  useEffect(() => {
    if (hasPortSuggestion || !existingServers || !isSystemInfoLoaded) return
    const usedPorts = new Set(existingServers.map((server) => server.port))
    for (let candidate = portRange.min; candidate <= portRange.max; candidate++) {
      if (!usedPorts.has(candidate)) {
        setPort(String(candidate))
        break
      }
    }
    setHasPortSuggestion(true)
  }, [existingServers, portRange, hasPortSuggestion, isSystemInfoLoaded])

  useEffect(() => {
    const fetchTypes = async () => {
      try {
        const types = await fetchSystemServerTypes()
        const ordered = [...(types || [])].sort((a, b) => (a.id === 'paper' ? -1 : b.id === 'paper' ? 1 : 0))
        setServerTypes(ordered)
        if (ordered.length > 0) setType(ordered[0].id)
      } catch (_err) {
      } finally {
        setLoadingTypes(false)
      }
    }
    fetchTypes()
  }, [])

  const buildSource = (): ServerSource | string => {
    if (sourceKind === 'modpack') {
      if (!modpackSelection) return 'Choose a modpack, or upload a .mrpack'
      return modpackSelection.kind === 'modrinth'
        ? { kind: 'modpack', projectId: modpackSelection.pack.projectId, versionId: modpackSelection.version.id }
        : { kind: 'modpack-upload', importId: modpackSelection.upload.importId }
    }
    if (sourceKind === 'backup') {
      return sourceBackup ? { kind: 'backup', backupId: sourceBackup.id } : 'Select the backup to start from'
    }
    if (sourceKind === 'import') {
      if (!archiveUpload.analysis) return 'Upload the archive to start from'
      return {
        kind: 'import',
        importId: archiveUpload.analysis.importId,
        selection: { preset: archivePreset, include: [], exclude: [] },
      }
    }
    return { kind: 'blank' }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()

    if (!name.trim()) {
      toast.error('Server name is required')
      return
    }

    const source = buildSource()
    if (typeof source === 'string') {
      toast.error(source)
      return
    }

    if (!isModpack && !version) {
      toast.error('Please select a version')
      return
    }

    if (isOlderThanSource && !isDowngradeConfirmed) {
      toast.error(`Confirm creating the server on a version older than the backup's ${sourceVersion}`)
      return
    }

    const portNum = parseInt(port, 10)
    if (Number.isNaN(portNum) || portNum < portRange.min || portNum > portRange.max) {
      setIsAdvancedOpen(true)
      toast.error(`Port must be between ${portRange.min} and ${portRange.max}`)
      return
    }

    const ramMinNum = parseInt(ramMin, 10)
    const ramMaxNum = parseInt(ramMax, 10)
    if (Number.isNaN(ramMinNum) || Number.isNaN(ramMaxNum) || ramMinNum < 512 || ramMaxNum < ramMinNum) {
      setIsAdvancedOpen(true)
      toast.error('Invalid RAM configuration')
      return
    }

    if (ramMaxNum > ramLimit) {
      setIsAdvancedOpen(true)
      toast.error(`Maximum RAM cannot exceed ${ramLimit} MB on this host`)
      return
    }

    const isBlankWorld = source.kind === 'blank'
    const settingsError = isBlankWorld ? gameplayError(effectiveGameplay) : null
    if (settingsError) {
      setIsAdvancedOpen(true)
      toast.error(settingsError)
      return
    }

    if (!isEulaAccepted) {
      toast.error('Accept the Minecraft EULA to create a server')
      return
    }

    try {
      if (isModpack) {
        // The pack decides the software and version; the server installs it in the background.
        const created = await createServerMutation.mutateAsync({
          name: name.trim(),
          port: portNum,
          ramMinMb: ramMinNum,
          ramMaxMb: ramMaxNum,
          eulaAccepted: isEulaAccepted,
          source,
          startAfterInstall: shouldStartAfterCreate,
        })
        toast.success('Server created. Installing the modpack…')
        navigate(serverPath(created.id))
        return
      }

      const created = await createServerMutation.mutateAsync({
        name: name.trim(),
        type,
        version,
        port: portNum,
        ramMinMb: ramMinNum,
        ramMaxMb: ramMaxNum,
        eulaAccepted: isEulaAccepted,
        source,
        properties: isBlankWorld ? toInitialProperties(worldGeneration, effectiveGameplay, version) : undefined,
        confirmDowngrade: isOlderThanSource && isDowngradeConfirmed,
      })
      toast.success('Server created successfully')
      if (shouldStartAfterCreate) await startCreatedServer(created.id)
      navigate(serverPath(created.id))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to create server')
    }
  }

  return (
    <Page>
      <PageHeader
        title="New server"
        description={
          <p className="-mt-1 text-16 text-muted">
            Allay downloads the server software and keeps its files in the data directory.
          </p>
        }
        className="pb-7"
      />
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        className={cn('flex max-w-[calc(45rem+9rem)] flex-col gap-7 pb-16', pageGutter)}
      >
        <FormSection title="Start from">
          <fieldset className="flex flex-col gap-2">
            <legend className="sr-only">Where the server starts from</legend>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[repeat(2,minmax(0,1fr))] xl:grid-cols-[repeat(4,minmax(0,1fr))]">
              {sourceOptions.map((option) => (
                <RadioCard
                  key={option.value}
                  name="source"
                  value={option.value}
                  checked={sourceKind === option.value}
                  onSelect={selectSourceKind}
                  title={option.title}
                  description={option.description}
                  disabled={loading || isUploading}
                />
              ))}
            </div>
          </fieldset>
          {sourceKind === 'backup' && (
            <BackupSourcePicker
              backups={completedBackups}
              isLoading={loadingBackups}
              selectedBackupId={sourceBackup?.id ?? ''}
              onSelect={selectBackup}
              disabled={loading}
            />
          )}
          {sourceKind === 'import' && (
            <ArchiveSourcePicker
              analysis={archiveUpload.analysis}
              fileName={archiveUpload.fileName}
              uploadProgress={archiveUpload.progress}
              preset={archivePreset}
              onPresetChange={setArchivePreset}
              onFileSelected={uploadArchive}
              onReplaceFile={() => setArchiveUpload(EMPTY_UPLOAD)}
              disabled={loading}
            />
          )}
          {sourceKind === 'modpack' && (
            <ModpackSourcePicker selection={modpackSelection} onSelectionChange={selectModpack} disabled={loading} />
          )}
        </FormSection>

        <FormSection title="Server">
          <Field
            label="Name"
            htmlFor="name"
            hint="Shown in the list and the console. You can rename it later."
            hintId="name-hint"
          >
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="My Minecraft Server"
              maxLength={NAME_MAX_LENGTH}
              aria-describedby="name-hint"
              required
              disabled={loading}
            />
          </Field>
          {isModpack ? (
            <ModpackSoftware selection={modpackSelection} />
          ) : (
            <>
              <fieldset className="flex flex-col gap-2" aria-busy={loadingTypes}>
                <legend className="mb-1.5 text-13 font-medium text-text-2">Software</legend>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-[repeat(2,minmax(0,1fr))]">
                  {loadingTypes
                    ? ['first', 'second'].map((key) => <Skeleton key={key} className="h-[4.75rem] rounded-card" />)
                    : serverTypes.map((serverType) => (
                        <RadioCard
                          key={serverType.id}
                          name="type"
                          value={serverType.id}
                          checked={type === serverType.id}
                          onSelect={selectType}
                          title={serverType.name}
                          description={serverTypeDescriptions[serverType.id]}
                          disabled={loading}
                        />
                      ))}
                </div>
              </fieldset>
              <Field
                label="Version"
                htmlFor="version"
                hint={versionHint(sourceKind, sourceBackup, type)}
                hintId="version-hint"
              >
                <Select
                  value={version || undefined}
                  // Inside a form, Radix echoes '' from its hidden native select before the options mount.
                  onValueChange={(nextVersion) => nextVersion && setPickedVersion(nextVersion)}
                  disabled={loading || loadingVersions || !type}
                >
                  <SelectTrigger id="version" aria-describedby="version-hint" isMono>
                    <SelectValue placeholder={loadingVersions ? 'Loading…' : 'Select version'} />
                  </SelectTrigger>
                  <SelectContent>
                    {availableVersions.map((v) => (
                      <SelectItem key={v} value={v} isMono>
                        {v}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </>
          )}
          {isOlderThanSource && (
            <div className="flex items-start gap-3 rounded-card border border-border bg-well px-4 py-3">
              <Checkbox
                id="confirm-downgrade"
                checked={isDowngradeConfirmed}
                onCheckedChange={(checked) => setIsDowngradeConfirmed(checked === true)}
                disabled={loading}
                className="mt-px"
              />
              <Label htmlFor="confirm-downgrade" className="text-14 font-normal leading-[1.5] text-text-2">
                The backup was saved with {sourceVersion}. Opening a world in an older version can corrupt it; create
                the server on <span className="font-mono text-13">{version}</span> anyway.
              </Label>
            </div>
          )}
        </FormSection>

        <AdvancedSettings
          isOpen={isAdvancedOpen}
          onOpenChange={setIsAdvancedOpen}
          summary={advancedSummary({
            port,
            ramMin,
            ramMax,
            gameplay: sourceKind === 'blank' ? effectiveGameplay : null,
          })}
          panelRef={advancedPanelRef}
        >
          <FormSection title="Resources" headingLevel="h3">
            <div className="grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)_minmax(0,1fr)]">
              <Field
                label="Port"
                htmlFor="port"
                hint={`Allowed range: ${portRange.min}–${portRange.max}`}
                hintId="port-hint"
              >
                <Input
                  id="port"
                  type="number"
                  inputMode="numeric"
                  value={port}
                  onChange={(e) => setPort(e.target.value)}
                  min={portRange.min}
                  max={portRange.max}
                  aria-describedby="port-hint"
                  required
                  disabled={loading}
                  isMono
                />
              </Field>
              <Field label="Minimum memory" htmlFor="ram-min">
                <Input
                  id="ram-min"
                  type="number"
                  inputMode="numeric"
                  value={ramMin}
                  onChange={(e) => {
                    setHasEditedRam(true)
                    setRamMin(e.target.value)
                  }}
                  min={512}
                  trailing="MB"
                  required
                  disabled={loading}
                  isMono
                />
              </Field>
              <Field
                label="Maximum memory"
                htmlFor="ram-max"
                hint={
                  isModpack
                    ? `Up to ${ramLimit} MB here; modpacks usually need 4–8 GB`
                    : `Up to ${ramLimit} MB on this host`
                }
                hintId="ram-max-hint"
              >
                <Input
                  id="ram-max"
                  type="number"
                  inputMode="numeric"
                  value={ramMax}
                  onChange={(e) => {
                    setHasEditedRam(true)
                    setRamMax(e.target.value)
                  }}
                  min={512}
                  max={ramLimit}
                  trailing="MB"
                  aria-describedby="ram-max-hint"
                  required
                  disabled={loading}
                  isMono
                />
              </Field>
            </div>
          </FormSection>

          {sourceKind === 'blank' && (
            <>
              <FormSection
                title="World"
                description="Used once, when the server generates the world on its first start."
                headingLevel="h3"
              >
                <WorldGenerationFields
                  settings={worldGeneration}
                  onChange={setWorldGeneration}
                  version={version}
                  disabled={loading}
                />
              </FormSection>
              <FormSection title="Gameplay" description="You can change these later in Settings." headingLevel="h3">
                <GameplayFields
                  settings={effectiveGameplay}
                  onChange={changeGameplay}
                  version={version}
                  disabled={loading}
                />
              </FormSection>
            </>
          )}
        </AdvancedSettings>

        <div className="mt-5 flex flex-col gap-10 border-t border-border pt-[2.125rem]">
          <div className="flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <Checkbox
                id="eula"
                checked={isEulaAccepted}
                onCheckedChange={(checked) => setIsEulaAccepted(checked === true)}
                disabled={loading}
                className="mt-px"
              />
              <Label htmlFor="eula" className="text-14 font-normal leading-[1.5] text-text-2">
                I accept the{' '}
                <a
                  href="https://aka.ms/MinecraftEULA"
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-xs text-text underline underline-offset-2 hover:text-text-2"
                >
                  Minecraft End User License Agreement
                </a>
                . Allay writes <code className="font-mono text-13">eula=true</code> to the server on my behalf.
              </Label>
            </div>
            <div className="flex items-start gap-3">
              <Checkbox
                id="start-after-create"
                checked={shouldStartAfterCreate}
                onCheckedChange={(checked) => setShouldStartAfterCreate(checked === true)}
                disabled={loading}
                className="mt-px"
              />
              <Label htmlFor="start-after-create" className="text-14 font-normal leading-[1.5] text-text-2">
                Start the server once it is created
              </Label>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Button
                type="submit"
                variant="primary"
                size="xl"
                isLoading={loading}
                disabled={isUploading}
                className="px-7"
              >
                {loading ? 'Creating…' : 'Create server'}
              </Button>
              <Button asChild variant="ghost" size="xl">
                <Link to="/servers">Cancel</Link>
              </Button>
            </div>
            {loading && (sourceKind === 'backup' || sourceKind === 'import') && (
              <p className="text-13 text-muted" aria-live="polite">
                Copying the world can take a few minutes for large backups. Keep this page open.
              </p>
            )}
          </div>
        </div>
      </form>
    </Page>
  )
}

function ModpackSoftware({ selection }: { selection: ModpackSelection | null }) {
  const software =
    selection?.kind === 'modrinth'
      ? `${selection.version.loaders.map(formatServerType).join(', ')} · Minecraft ${selection.version.gameVersions[0] ?? '?'}`
      : selection?.kind === 'upload'
        ? `${formatServerType(selection.upload.loader)} ${selection.upload.loaderVersion} · Minecraft ${selection.upload.minecraftVersion}`
        : null

  return (
    <div className="flex flex-col gap-1">
      <p className="text-13 font-medium text-text-2">Software</p>
      <p className="text-14 text-text">
        {software ? <span className="font-mono text-13">{software}</span> : 'Set by the modpack you choose'}
      </p>
      <p className="text-13 text-muted">Allay installs the loader and Minecraft version the modpack was built for.</p>
    </div>
  )
}

async function startCreatedServer(serverId: string) {
  try {
    await startServer(serverId)
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'unknown error'
    toast.error(`The server was created but did not start: ${reason}`)
  }
}

function versionHint(sourceKind: SourceKind, sourceBackup: SourceBackup | null, type: string): string | undefined {
  if (sourceKind === 'import') return "Pick the version the archive's world was saved with, or a newer one."
  if (sourceKind === 'backup' && sourceBackup && !sourceBackup.serverVersion)
    return 'This backup predates version tracking. Pick the version its world was saved with, or a newer one.'
  return type ? `Latest ${formatServerType(type)} build listed first.` : undefined
}

function advancedSummary({
  port,
  ramMin,
  ramMax,
  gameplay,
}: {
  port: string
  ramMin: string
  ramMax: string
  gameplay: GameplaySettings | null
}): string {
  const parts = [`Port ${port}`, `${gigabytes(Number(ramMin))}–${gigabytes(Number(ramMax))} GB memory`]
  if (gameplay) parts.push(`${capitalize(gameplay.gamemode)}, ${gameplay.difficulty}`)
  return parts.join(' · ')
}

const capitalize = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

interface FormSectionProps {
  title: string
  description?: string
  headingLevel?: 'h2' | 'h3'
  children: ReactNode
}

function FormSection({ title, description, headingLevel: Heading = 'h2', children }: FormSectionProps) {
  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-col gap-1 border-b border-border pb-3">
        <Heading className={cn('font-medium text-text', Heading === 'h2' ? 'text-18' : 'text-16')}>{title}</Heading>
        {description && <p className="text-13 text-muted">{description}</p>}
      </div>
      {children}
    </section>
  )
}
