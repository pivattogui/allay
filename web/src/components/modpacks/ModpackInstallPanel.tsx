import { Circle, CircleCheck, LoaderCircle, RotateCw, Trash2 } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { DeleteServerDialog } from '@/components/server/DeleteServerDialog'
import { ModrinthIcon } from '@/components/shared/ModrinthIcon'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Progress } from '@/components/ui/progress'
import { useRetryInstall } from '@/hooks/useModpacks'
import { useServerLifecycle } from '@/hooks/useServerLifecycle'
import { useWebSocket } from '@/hooks/useWebSocket'
import { formatServerType } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useWebSocketStore } from '@/stores'
import type { InstallProgress } from '@/types/modpack'
import type { Server } from '@/types/server'

type StepStatus = 'done' | 'active' | 'pending'

interface InstallStepDefinition {
  label: string
  phases: InstallProgress['phase'][]
}

function installSteps(loaderName: string): InstallStepDefinition[] {
  return [
    { label: 'Download the modpack', phases: ['downloading', 'reading'] },
    { label: 'Download its mods', phases: ['files'] },
    { label: 'Copy its configuration', phases: ['overrides'] },
    { label: `Install ${loaderName}`, phases: ['loader'] },
    { label: 'Write server.properties', phases: ['finishing'] },
  ]
}

/** Stands in for the console while a modpack server installs, or after its install failed. */
export function ModpackInstallPanel({ server }: { server: Server }) {
  // Joining the server channel is what brings the install events in.
  useWebSocket({ serverId: server.id, channels: ['status'] })
  const progress = useWebSocketStore((state) => state.installProgress[server.id])
  const packName = [server.modpack?.name, server.modpack?.versionNumber].filter(Boolean).join(' ') || 'the modpack'

  return (
    <section
      aria-labelledby="install-title"
      className="flex max-w-[44rem] flex-col gap-6 rounded-card border border-border bg-panel p-6"
    >
      <div className="flex items-start gap-4">
        <ModrinthIcon iconUrl={server.modpack?.iconUrl} size="lg" />
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id="install-title" className="text-18 font-medium text-text">
            {server.install?.state === 'failed' ? `${packName} did not install` : `Installing ${packName}`}
          </h2>
          <p className="font-mono text-13 text-muted">
            {formatServerType(server.type)} · Minecraft {server.version}
          </p>
        </div>
      </div>

      {server.install?.state === 'failed' ? (
        <InstallFailure server={server} />
      ) : (
        <InstallSteps loaderName={formatServerType(server.type)} progress={progress} />
      )}
    </section>
  )
}

function InstallSteps({ loaderName, progress }: { loaderName: string; progress: InstallProgress | undefined }) {
  const steps = installSteps(loaderName)
  const activeIndex = Math.max(
    0,
    steps.findIndex((step) => progress?.phase && step.phases.includes(progress.phase)),
  )

  return (
    <div className="flex flex-col gap-5">
      <ol aria-label="Install steps" className="flex flex-col gap-3">
        {steps.map((step, index) => {
          const status: StepStatus = index < activeIndex ? 'done' : index === activeIndex ? 'active' : 'pending'
          return (
            <InstallStep key={step.label} label={step.label} status={status}>
              {status === 'active' && progress && <StepDetail progress={progress} />}
            </InstallStep>
          )
        })}
      </ol>
      <p className="text-13 text-muted">
        Large modpacks take a few minutes. You can leave this page; the install keeps going.
      </p>
    </div>
  )
}

const stepIcons = { done: CircleCheck, active: LoaderCircle, pending: Circle } as const

function InstallStep({ label, status, children }: { label: string; status: StepStatus; children?: ReactNode }) {
  return (
    <li className="flex items-start gap-3" aria-current={status === 'active' ? 'step' : undefined}>
      <Icon
        glyph={stepIcons[status]}
        className={cn(
          'mt-0.5',
          status === 'done' && 'text-ok',
          status === 'active' && 'animate-spin text-text motion-reduce:animate-none',
          status === 'pending' && 'text-faint',
        )}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <span className={cn('text-14', status === 'pending' ? 'text-muted' : 'text-text')}>
          {label}
          {status === 'done' && <span className="sr-only"> (done)</span>}
        </span>
        {children}
      </div>
    </li>
  )
}

function StepDetail({ progress }: { progress: InstallProgress }) {
  if (progress.phase === 'files' && progress.total) {
    const done = progress.done ?? 0
    return (
      <div className="flex flex-col gap-1.5">
        <Progress value={(done / progress.total) * 100} label="Mods downloaded" />
        <span className="font-mono text-12 text-muted">
          {done} of {progress.total} files
        </span>
      </div>
    )
  }

  return progress.message ? <p className="truncate font-mono text-12 text-muted">{progress.message}</p> : null
}

function InstallFailure({ server }: { server: Server }) {
  const navigate = useNavigate()
  const retryInstall = useRetryInstall(server.id)
  const lifecycle = useServerLifecycle(server)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)

  const retry = () =>
    retryInstall.mutate(undefined, {
      onError: (error) => toast.error(error.message),
    })

  return (
    <div className="flex flex-col gap-4">
      <div role="alert" className="flex flex-col gap-2 rounded-card border border-bad-border bg-bad-soft p-4">
        <p className="text-14 font-medium text-text">What went wrong</p>
        <pre className="max-h-60 overflow-auto whitespace-pre-wrap break-words font-mono text-12 text-text-2">
          {server.install?.error ?? 'The install stopped without a reason.'}
        </pre>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" icon={RotateCw} onClick={retry} isLoading={retryInstall.isPending}>
          Try again
        </Button>
        <Button variant="danger-ghost" icon={Trash2} onClick={() => setIsDeleteOpen(true)}>
          Delete server
        </Button>
      </div>
      <DeleteServerDialog
        serverName={server.name}
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        onConfirm={() => lifecycle.remove({ onSuccess: () => navigate('/servers') })}
        isDeleting={lifecycle.isDeleting}
      />
    </div>
  )
}
