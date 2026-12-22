import { useEffect, useState } from 'react'
import { ErrorState } from '@/components/shared/ErrorState'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/hooks/use-toast'
import { useRawServerProperties, useUpdateRawServerProperties } from '@/hooks/useServerProperties'
import { SettingsActions } from '../SettingsControls'

interface RawPropertiesSectionProps {
  serverId: string
}

export function RawPropertiesSection({ serverId }: RawPropertiesSectionProps) {
  const { data: savedContent, isLoading, error } = useRawServerProperties(serverId)
  const updateRaw = useUpdateRawServerProperties(serverId)
  const [content, setContent] = useState('')
  const { toast } = useToast()

  useEffect(() => {
    setContent(savedContent ?? '')
  }, [savedContent])

  const hasChanges = content !== (savedContent ?? '')

  const handleSave = async () => {
    try {
      const result = await updateRaw.mutateAsync(content)
      toast({
        title: 'server.properties saved',
        description: result.portConflict
          ? 'server-port is used by another server; the panel kept the previous port'
          : result.needsRestart
            ? 'Restart the server to apply the changes'
            : undefined,
        variant: result.portConflict ? 'destructive' : 'default',
      })
    } catch (saveError) {
      toast({
        title: 'Failed to save server.properties',
        description: saveError instanceof Error ? saveError.message : undefined,
        variant: 'destructive',
      })
    }
  }

  if (isLoading) return <Skeleton className="h-80 w-full rounded-card" />

  if (error) {
    return <ErrorState title="Failed to load server.properties." />
  }

  return (
    <div className="flex flex-col gap-4">
      <Label htmlFor="raw-properties">server.properties</Label>
      <Textarea
        id="raw-properties"
        value={content}
        onChange={(e) => setContent(e.target.value)}
        className="min-h-96"
        isMono
        spellCheck={false}
        wrap="off"
        aria-describedby="raw-properties-hint"
        placeholder={savedContent === null ? 'The file is created on the first start.' : undefined}
      />
      <p id="raw-properties-hint" className="text-12 text-faint">
        Comments and key order are kept. RCON settings are managed by Allay and are not shown here.
      </p>
      <SettingsActions
        hasChanges={hasChanges}
        isSaving={updateRaw.isPending}
        onSave={handleSave}
        onDiscard={() => setContent(savedContent ?? '')}
        saveLabel="Save"
      />
    </div>
  )
}
