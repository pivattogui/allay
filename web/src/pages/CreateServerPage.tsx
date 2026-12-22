import { type FormEvent, type ReactNode, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Page, PageHeader, pageGutter } from '@/components/layout/Page'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Field, Label } from '@/components/ui/label'
import { RadioCard } from '@/components/ui/radio-card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useCreateServer } from '@/hooks/useServerActions'
import { useServers } from '@/hooks/useServers'
import { maxServerRamMb, SERVER_RAM_LIMIT_MB } from '@/hooks/useSystemInfo'
import { fetchSystemInfo, fetchSystemServerTypes, fetchSystemVersions } from '@/lib/api'
import { formatServerType } from '@/lib/format'
import { serverPath } from '@/lib/serverRoutes'
import { cn } from '@/lib/utils'

interface ServerType {
  id: string
  name: string
}

// The API lists types by id and name only; the one-line pitch is UI copy.
const serverTypeDescriptions: Record<string, string> = {
  paper: 'Runs plugins, tuned for performance',
  vanilla: 'The official server, unmodified',
}

export function CreateServerPage() {
  const navigate = useNavigate()
  const createServerMutation = useCreateServer()
  const { data: existingServers } = useServers()

  const [name, setName] = useState('')
  const [type, setType] = useState('')
  const [version, setVersion] = useState('')
  const [port, setPort] = useState('25565')
  const [ramMin, setRamMin] = useState('1024')
  const [ramMax, setRamMax] = useState('2048')

  const [portRange, setPortRange] = useState({ min: 25565, max: 25575 })
  const [ramLimit, setRamLimit] = useState(SERVER_RAM_LIMIT_MB)
  const [isEulaAccepted, setIsEulaAccepted] = useState(false)

  const [serverTypes, setServerTypes] = useState<ServerType[]>([])
  const [loadingTypes, setLoadingTypes] = useState(true)
  const [availableVersions, setAvailableVersions] = useState<string[]>([])
  const [loadingVersions, setLoadingVersions] = useState(false)
  const [hasPortSuggestion, setHasPortSuggestion] = useState(false)
  const [isSystemInfoLoaded, setIsSystemInfoLoaded] = useState(false)

  const loading = createServerMutation.isPending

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

  useEffect(() => {
    if (!type) return

    const fetchVersions = async () => {
      setLoadingVersions(true)
      setVersion('')
      try {
        const versions = await fetchSystemVersions(type)
        setAvailableVersions(versions || [])
        if (versions?.length > 0) setVersion(versions[0])
      } catch (_err) {
        setAvailableVersions([])
      } finally {
        setLoadingVersions(false)
      }
    }
    fetchVersions()
  }, [type])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()

    if (!name.trim()) {
      toast.error('Server name is required')
      return
    }

    if (!version) {
      toast.error('Please select a version')
      return
    }

    const portNum = parseInt(port, 10)
    if (Number.isNaN(portNum) || portNum < portRange.min || portNum > portRange.max) {
      toast.error(`Port must be between ${portRange.min} and ${portRange.max}`)
      return
    }

    const ramMinNum = parseInt(ramMin, 10)
    const ramMaxNum = parseInt(ramMax, 10)
    if (Number.isNaN(ramMinNum) || Number.isNaN(ramMaxNum) || ramMinNum < 512 || ramMaxNum < ramMinNum) {
      toast.error('Invalid RAM configuration')
      return
    }

    if (ramMaxNum > ramLimit) {
      toast.error(`Maximum RAM cannot exceed ${ramLimit} MB on this host`)
      return
    }

    if (!isEulaAccepted) {
      toast.error('Accept the Minecraft EULA to create a server')
      return
    }

    try {
      const created = await createServerMutation.mutateAsync({
        name: name.trim(),
        type,
        version,
        port: portNum,
        ramMinMb: ramMinNum,
        ramMaxMb: ramMaxNum,
        eulaAccepted: isEulaAccepted,
      })
      toast.success('Server created successfully')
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
      <form onSubmit={handleSubmit} className={cn('flex max-w-[calc(45rem+9rem)] flex-col gap-7 pb-16', pageGutter)}>
        <FormSection title="Identity">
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
              aria-describedby="name-hint"
              required
              disabled={loading}
            />
          </Field>
        </FormSection>

        <FormSection title="Software">
          <fieldset className="flex flex-col gap-2" aria-busy={loadingTypes}>
            <legend className="sr-only">Server type</legend>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[repeat(2,minmax(0,1fr))]">
              {loadingTypes
                ? ['first', 'second'].map((key) => <Skeleton key={key} className="h-[4.75rem] rounded-card" />)
                : serverTypes.map((serverType) => (
                    <RadioCard
                      key={serverType.id}
                      name="type"
                      value={serverType.id}
                      checked={type === serverType.id}
                      onSelect={setType}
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
            hint={type ? `Latest ${formatServerType(type)} build listed first.` : undefined}
            hintId="version-hint"
          >
            <Select
              value={version || undefined}
              // Inside a form, Radix echoes '' from its hidden native select before the options mount.
              onValueChange={(nextVersion) => nextVersion && setVersion(nextVersion)}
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
        </FormSection>

        <FormSection title="Resources">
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
                onChange={(e) => setRamMin(e.target.value)}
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
              hint={`Up to ${ramLimit} MB on this host`}
              hintId="ram-max-hint"
            >
              <Input
                id="ram-max"
                type="number"
                inputMode="numeric"
                value={ramMax}
                onChange={(e) => setRamMax(e.target.value)}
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

        <div className="mt-5 flex flex-col gap-10 border-t border-border pt-[2.125rem]">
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

          <div className="flex items-center gap-2">
            <Button type="submit" variant="primary" size="xl" isLoading={loading} className="px-7">
              {loading ? 'Creating…' : 'Create server'}
            </Button>
            <Button asChild variant="ghost" size="xl">
              <Link to="/servers">Cancel</Link>
            </Button>
          </div>
        </div>
      </form>
    </Page>
  )
}

function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-5">
      <h2 className="border-b border-border pb-3 text-18 font-medium text-text">{title}</h2>
      {children}
    </section>
  )
}
