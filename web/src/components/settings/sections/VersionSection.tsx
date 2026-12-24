import { ArrowRightLeft, RefreshCw, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Icon } from '@/components/ui/icon'
import { Input } from '@/components/ui/input'
import { Field, Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { useJavaVersions, useRefreshJavaVersions } from '@/hooks/useJavaVersions'
import { useMinecraftVersions } from '@/hooks/useMinecraftVersions'
import { type ServerConfig, useUpdateServerConfig } from '@/hooks/useServerConfig'
import { useVersionMigration } from '@/hooks/useVersionMigration'
import { formatServerType } from '@/lib/format'
import { isDowngrade } from '@/lib/minecraftVersion'
import { isModLoaderType } from '@/lib/serverSoftware'
import { SettingsGroup } from '../SettingsControls'

interface VersionSectionProps {
  serverId: string
  config: ServerConfig
  isRunning: boolean
}

export function VersionSection({ serverId, config, isRunning }: VersionSectionProps) {
  const isModded = isModLoaderType(config.type)
  const [selectedType, setSelectedType] = useState<'vanilla' | 'paper'>(config.type === 'paper' ? 'paper' : 'vanilla')
  const [selectedVersion, setSelectedVersion] = useState(config.version)
  const [selectedJava, setSelectedJava] = useState(config.javaPath || '')
  const [showMigrationDialog, setShowMigrationDialog] = useState(false)
  const [isDowngradeAcknowledged, setIsDowngradeAcknowledged] = useState(false)
  const { toast } = useToast()

  const { data: javaVersions = [], isLoading: loadingJava } = useJavaVersions()
  const refreshJava = useRefreshJavaVersions()
  // A modded server has no migration to offer, so it lists no versions.
  const {
    data: versions = [],
    isLoading: loadingVersions,
    isError: versionsError,
  } = useMinecraftVersions(isModded ? '' : selectedType)
  const migrate = useVersionMigration(serverId)
  const updateConfig = useUpdateServerConfig(serverId)

  const hasVersionChange = selectedType !== config.type || selectedVersion !== config.version
  const hasJavaChange = selectedJava !== (config.javaPath || '')
  const isDowngradeSelected = isDowngrade(config.version, selectedVersion)

  const handleMigrate = async () => {
    try {
      const result = await migrate.mutateAsync({
        type: selectedType,
        version: selectedVersion,
        confirmDowngrade: isDowngradeSelected && isDowngradeAcknowledged,
      })
      toast({
        title: 'Migration successful',
        description: `Backup created: ${result.backupId}`,
      })
      setShowMigrationDialog(false)
    } catch (error) {
      toast({
        title: 'Migration failed',
        description: error instanceof Error ? error.message : undefined,
        variant: 'destructive',
      })
    }
  }

  const handleSaveJava = async () => {
    try {
      await updateConfig.mutateAsync({
        javaPath: selectedJava || null,
      })
      toast({ title: 'Java path updated successfully' })
    } catch {
      toast({ title: 'Failed to update Java path', variant: 'destructive' })
    }
  }

  return (
    <div className="flex flex-col gap-10">
      {isModded ? (
        <SettingsGroup
          title="Server Version"
          description="The loader and Minecraft version its modpack was built for. Its mods only load on these, so the server keeps them."
        >
          <dl className="grid grid-cols-2 gap-4 sm:max-w-[28rem]">
            <div className="flex flex-col gap-1">
              <dt className="text-13 text-muted">Loader</dt>
              <dd className="font-mono text-14 text-text">
                {formatServerType(config.type)} {config.loaderVersion}
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-13 text-muted">Minecraft</dt>
              <dd className="font-mono text-14 text-text">{config.version}</dd>
            </div>
          </dl>
        </SettingsGroup>
      ) : (
        <SettingsGroup
          title="Change Server Version"
          description={
            <>
              Currently{' '}
              <span className="font-mono text-text-2">
                {formatServerType(config.type)} {config.version}
              </span>
              . A backup is created before the switch.
            </>
          }
        >
          {isRunning && (
            <p className="flex items-center gap-2 rounded-card border border-border bg-raised px-4 py-3 text-13 text-text">
              <Icon glyph={TriangleAlert} className="text-text-2" />
              Server must be stopped before migrating to a new version
            </p>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[repeat(2,minmax(0,1fr))]">
            <Field label="Server Type" htmlFor="migration-type">
              <Select
                value={selectedType}
                onValueChange={(v) => {
                  setSelectedType(v as 'vanilla' | 'paper')
                  setSelectedVersion('')
                }}
                disabled={isRunning}
              >
                <SelectTrigger id="migration-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="vanilla">Vanilla</SelectItem>
                  <SelectItem value="paper">Paper</SelectItem>
                </SelectContent>
              </Select>
            </Field>

            <Field label="Version" htmlFor="migration-version">
              <Select
                value={selectedVersion}
                onValueChange={setSelectedVersion}
                disabled={isRunning || loadingVersions}
              >
                <SelectTrigger id="migration-version" isMono>
                  <SelectValue placeholder={loadingVersions ? 'Loading...' : 'Select version'} />
                </SelectTrigger>
                <SelectContent>
                  {loadingVersions ? (
                    <SelectItem value="_loading" disabled>
                      Loading versions...
                    </SelectItem>
                  ) : versionsError ? (
                    <SelectItem value="_error" disabled>
                      Failed to load versions
                    </SelectItem>
                  ) : versions.length === 0 ? (
                    <SelectItem value="_empty" disabled>
                      No versions available
                    </SelectItem>
                  ) : (
                    versions.slice(0, 20).map((v) => (
                      <SelectItem key={v} value={v} isMono>
                        {v}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </Field>
          </div>

          <div>
            <Button
              variant="primary"
              size="lg"
              icon={ArrowRightLeft}
              onClick={() => setShowMigrationDialog(true)}
              disabled={!hasVersionChange || !selectedVersion || isRunning}
            >
              Migrate Version
            </Button>
          </div>
        </SettingsGroup>
      )}

      <SettingsGroup title="Java Runtime" description="Select a detected Java version or enter a custom path">
        <div className="flex gap-2">
          <Select
            value={selectedJava || '_system'}
            onValueChange={(v) => setSelectedJava(v === '_system' ? '' : v)}
            disabled={loadingJava}
          >
            <SelectTrigger aria-label="Java Runtime">
              <SelectValue placeholder={loadingJava ? 'Detecting Java...' : 'System default (java)'} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="_system">System default (java)</SelectItem>
              {javaVersions.map((jv) => (
                <SelectItem key={jv.path} value={jv.path}>
                  {jv.vendor ? `${jv.vendor} ` : ''}
                  {jv.version}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button size="lg" icon={RefreshCw} onClick={() => refreshJava.mutate()} isLoading={refreshJava.isPending}>
            Refresh
          </Button>
        </div>

        {selectedJava && (
          <Input
            value={selectedJava}
            onChange={(e) => setSelectedJava(e.target.value)}
            placeholder="/path/to/java"
            aria-label="Java path"
            isMono
          />
        )}

        <div>
          <Button
            variant="primary"
            size="lg"
            onClick={handleSaveJava}
            disabled={!hasJavaChange}
            isLoading={updateConfig.isPending}
          >
            Save Java Path
          </Button>
        </div>
      </SettingsGroup>

      <Dialog
        open={showMigrationDialog}
        onOpenChange={(open) => {
          setShowMigrationDialog(open)
          if (!open) setIsDowngradeAcknowledged(false)
        }}
      >
        <DialogContent>
          <DialogHeader icon={ArrowRightLeft} tone={isDowngradeSelected ? 'danger' : 'default'}>
            <DialogTitle>Confirm Version Migration</DialogTitle>
            <DialogDescription>
              This will create a backup and then update the server to the new version.
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="pl-14">
            <dl className="grid grid-cols-2 gap-4 rounded-card border border-border bg-well px-4 py-3">
              <div className="flex flex-col gap-1">
                <dt className="text-13 text-muted">From</dt>
                <dd className="font-mono text-14 text-text">
                  {formatServerType(config.type)} {config.version}
                </dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="text-13 text-muted">To</dt>
                <dd className="font-mono text-14 text-text">
                  {formatServerType(selectedType)} {selectedVersion}
                </dd>
              </div>
            </dl>

            <p className="text-13 text-muted">
              A backup will be created automatically before migration. You can restore from this backup if anything goes
              wrong.
            </p>

            {isDowngradeSelected && (
              <>
                <p className="rounded-card border border-bad-border bg-bad-soft px-4 py-3 text-13 text-text">
                  {selectedVersion} is older than {config.version}. Opening a world in an older version can corrupt it
                  permanently. Restore the automatic backup if the server fails to load the world.
                </p>
                <div className="flex items-center gap-3">
                  <Checkbox
                    id="acknowledge-downgrade"
                    checked={isDowngradeAcknowledged}
                    onCheckedChange={(checked) => setIsDowngradeAcknowledged(checked === true)}
                  />
                  <Label htmlFor="acknowledge-downgrade" className="text-14 font-normal">
                    I understand the world may be corrupted
                  </Label>
                </div>
              </>
            )}
          </DialogBody>

          <DialogFooter>
            <Button variant="ghost" size="lg" onClick={() => setShowMigrationDialog(false)}>
              Cancel
            </Button>
            <Button
              variant={isDowngradeSelected ? 'danger' : 'primary'}
              size="lg"
              onClick={handleMigrate}
              disabled={isDowngradeSelected && !isDowngradeAcknowledged}
              isLoading={migrate.isPending}
            >
              {migrate.isPending ? 'Migrating...' : 'Migrate Now'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
