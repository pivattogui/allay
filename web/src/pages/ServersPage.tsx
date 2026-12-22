import { Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Page, PageHeader, pageGutter } from '@/components/layout/Page'
import { ServersTable, ServersTableSkeleton } from '@/components/servers/ServersTable'
import { ErrorState } from '@/components/shared/ErrorState'
import { Lattice } from '@/components/texture/Lattice'
import { Button } from '@/components/ui/button'
import { useHostUsage } from '@/hooks/useHostUsage'
import { useServers } from '@/hooks/useServers'
import { gigabytes } from '@/lib/format'
import { cn } from '@/lib/utils'

const EMPTY_LATTICE_SEED = 23

export function ServersPage() {
  const { data: servers, isLoading, isError, refetch, isRefetching, dataUpdatedAt } = useServers()

  if (servers && servers.length === 0) return <EmptyServers />

  const newServerButton = (
    <Button asChild variant="primary" size="lg" icon={Plus}>
      <Link to="/servers/new">New server</Link>
    </Button>
  )

  return (
    <Page>
      <PageHeader title="Servers" description={servers && <HostFacts />} actions={newServerButton} />
      <div className={cn('pb-12', pageGutter)}>
        {isLoading && <ServersTableSkeleton />}
        {isError && !servers && (
          <ErrorState
            title="Couldn’t load servers"
            description="Allay did not answer. Check that the server process is running, then try again."
            onRetry={() => refetch()}
            isRetrying={isRefetching}
          />
        )}
        {servers && <ServersTable servers={servers} fetchedAt={dataUpdatedAt} />}
      </div>
    </Page>
  )
}

function HostFacts() {
  const usage = useHostUsage()

  return (
    <ul aria-label="Host summary" className="flex flex-wrap gap-x-8 gap-y-1 text-14 text-muted">
      <Fact value={String(usage.runningCount)}>of {usage.serverCount} running</Fact>
      <Fact value={`${gigabytes(usage.allocatedMb)} GB`}>
        {usage.totalRamMb !== null ? `of ${gigabytes(usage.totalRamMb)} GB allocated` : 'allocated'}
      </Fact>
      {usage.portCapacity !== null && (
        <Fact value={String(usage.portsInUse)}>of {usage.portCapacity} ports in use</Fact>
      )}
    </ul>
  )
}

function Fact({ value, children }: { value: string; children: ReactNode }) {
  return (
    <li className="flex items-baseline gap-1.5">
      <span className="font-mono text-text">{value}</span>
      <span>{children}</span>
    </li>
  )
}

function EmptyServers() {
  return (
    <Page hasHeaderTexture={false} className="min-h-full">
      <Lattice variant="field" seed={EMPTY_LATTICE_SEED} className="inset-0 -z-10" />
      <PageHeader title="Servers" />
      <section className={cn('flex flex-col pt-40 pb-24', pageGutter)}>
        <div className="flex max-w-[30rem] flex-col items-start gap-[1.875rem]">
          <div className="flex flex-col gap-2">
            <h2 className="text-28 font-medium text-text">No servers yet</h2>
            <p className="text-16 text-muted">Create your first Minecraft server to get started</p>
          </div>
          <Button asChild variant="primary" icon={Plus} className="h-10">
            <Link to="/servers/new">Create a server</Link>
          </Button>
        </div>
      </section>
    </Page>
  )
}
