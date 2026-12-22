import { Image, Trash2, Upload } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useDropzone } from 'react-dropzone'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Input } from '@/components/ui/input'
import { Field, Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'
import {
  type ServerConfig,
  useDeleteServerIcon,
  useUpdateServerConfig,
  useUpdateServerPort,
  useUploadServerIcon,
} from '@/hooks/useServerConfig'
import { useSystemInfo } from '@/hooks/useSystemInfo'
import { backendFetch as fetch } from '@/lib/backend'
import { formatServerType } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores'

interface MetadataSectionProps {
  serverId: string
  config: ServerConfig
}

export function MetadataSection({ serverId, config }: MetadataSectionProps) {
  const [name, setName] = useState(config.name)
  const [port, setPort] = useState(String(config.port))
  const [iconKey, setIconKey] = useState(Date.now())
  const [iconUrl, setIconUrl] = useState<string | null>(null)
  const { toast } = useToast()
  const token = useAuthStore((state) => state.token)

  // Fetch icon with auth header and create blob URL
  useEffect(() => {
    if (!config.iconPath) {
      setIconUrl(null)
      return
    }

    let objectUrl: string | null = null
    let isCancelled = false

    const fetchIcon = async () => {
      try {
        // The version parameter skips a cached copy right after an upload.
        const response = await fetch(`/api/servers/${serverId}/icon?v=${iconKey}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
        if (!response.ok) {
          if (!isCancelled) setIconUrl(null)
          return
        }
        const blob = await response.blob()
        if (isCancelled) return
        objectUrl = URL.createObjectURL(blob)
        setIconUrl(objectUrl)
      } catch {
        if (!isCancelled) setIconUrl(null)
      }
    }

    fetchIcon()

    return () => {
      isCancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [serverId, config.iconPath, token, iconKey])

  const updateConfig = useUpdateServerConfig(serverId)
  const updatePort = useUpdateServerPort(serverId)
  const { data: systemInfo } = useSystemInfo()
  const portRange = systemInfo?.portRange
  const uploadIcon = useUploadServerIcon(serverId)
  const deleteIcon = useDeleteServerIcon(serverId)

  const handleSaveName = async () => {
    if (name === config.name) return

    try {
      await updateConfig.mutateAsync({ name })
      toast({ title: 'Name updated successfully' })
    } catch {
      toast({ title: 'Failed to update name', variant: 'destructive' })
    }
  }

  const handleSavePort = async () => {
    const portNumber = parseInt(port, 10)
    if (Number.isNaN(portNumber) || portNumber === config.port) return

    if (portRange && (portNumber < portRange.min || portNumber > portRange.max)) {
      toast({ title: `Port must be between ${portRange.min} and ${portRange.max}`, variant: 'destructive' })
      return
    }

    try {
      await updatePort.mutateAsync(portNumber)
      toast({ title: 'Port updated', description: 'Restart the server for the new port to take effect' })
    } catch (error) {
      toast({
        title: 'Failed to update port',
        description: error instanceof Error ? error.message : undefined,
        variant: 'destructive',
      })
    }
  }

  const handleIconUpload = async (file: File) => {
    try {
      await uploadIcon.mutateAsync(file)
      setIconKey(Date.now()) // Force image refresh
      toast({ title: 'Icon uploaded successfully' })
    } catch {
      toast({ title: 'Failed to upload icon', variant: 'destructive' })
    }
  }

  const handleDeleteIcon = async () => {
    try {
      await deleteIcon.mutateAsync()
      toast({ title: 'Icon removed successfully' })
    } catch {
      toast({ title: 'Failed to remove icon', variant: 'destructive' })
    }
  }

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: { 'image/*': ['.png', '.jpg', '.jpeg', '.gif'] },
    maxSize: 5 * 1024 * 1024,
    multiple: false,
    onDrop: (files) => {
      if (files[0]) handleIconUpload(files[0])
    },
  })

  const isLoading = updateConfig.isPending || uploadIcon.isPending || deleteIcon.isPending

  return (
    <div className="flex flex-col gap-10">
      <Field label="Server Name" htmlFor="name" hint="Display name for the server (1-50 characters)" hintId="name-hint">
        <div className="flex gap-2">
          <Input
            id="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="My Server"
            maxLength={50}
            aria-describedby="name-hint"
          />
          <Button
            variant="primary"
            size="lg"
            onClick={handleSaveName}
            disabled={name === config.name || isLoading}
            isLoading={updateConfig.isPending}
          >
            Save
          </Button>
        </div>
      </Field>

      <Field
        label="Server Port"
        htmlFor="port"
        hint={`${portRange ? `Allowed range: ${portRange.min}–${portRange.max}. ` : ''}Applies on the next start.`}
        hintId="port-hint"
      >
        <div className="flex gap-2">
          <Input
            id="port"
            type="number"
            inputMode="numeric"
            value={port}
            onChange={(e) => setPort(e.target.value)}
            min={portRange?.min}
            max={portRange?.max}
            aria-describedby="port-hint"
            className="w-40"
            isMono
          />
          <Button
            variant="primary"
            size="lg"
            onClick={handleSavePort}
            disabled={port === String(config.port)}
            isLoading={updatePort.isPending}
          >
            Save
          </Button>
        </div>
      </Field>

      <div className="flex flex-col gap-2">
        <Label>Server Icon</Label>
        <div className="flex items-start gap-4">
          <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-card border border-border bg-well">
            {config.iconPath && iconUrl ? (
              <img src={iconUrl} alt="Server icon" className="size-full object-cover [image-rendering:pixelated]" />
            ) : (
              <Icon glyph={Image} size={20} className="text-faint" />
            )}
          </div>

          <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
            <div
              {...getRootProps()}
              className={cn(
                'flex w-full cursor-pointer flex-col items-center gap-1 rounded-card border border-dashed p-4 text-center transition-colors duration-fast',
                isDragActive ? 'border-text bg-hover' : 'border-border-strong bg-well hover:bg-hover',
                uploadIcon.isPending && 'pointer-events-none opacity-50',
              )}
            >
              <input {...getInputProps()} aria-label="Upload server icon" />
              <Icon glyph={Upload} className="text-muted" />
              <p className="text-13 text-text-2">
                {isDragActive ? 'Drop image here' : 'Drag & drop or click to upload'}
              </p>
              <p className="text-12 text-faint">PNG, JPG, GIF (max 5MB, will resize to 64x64)</p>
            </div>

            {config.iconPath && (
              <Button variant="danger-ghost" icon={Trash2} onClick={handleDeleteIcon} isLoading={deleteIcon.isPending}>
                Remove Icon
              </Button>
            )}
          </div>
        </div>
      </div>

      <dl className="grid grid-cols-3 gap-4 border-t border-border pt-6">
        <div className="flex flex-col gap-1">
          <dt className="text-13 text-muted">Type</dt>
          <dd className="font-mono text-14 text-text">{formatServerType(config.type)}</dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-13 text-muted">Version</dt>
          <dd className="font-mono text-14 text-text">{config.version}</dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-13 text-muted">Port</dt>
          <dd className="font-mono text-14 text-text">{config.port}</dd>
        </div>
      </dl>
    </div>
  )
}
