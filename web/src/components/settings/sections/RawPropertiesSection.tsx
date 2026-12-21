import { Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/hooks/use-toast'
import { useRawServerProperties, useUpdateRawServerProperties } from '@/hooks/useServerProperties'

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

  if (isLoading) return <Skeleton className="h-64 w-full" />

  if (error) {
    return <p className="text-sm text-destructive">Failed to load server.properties.</p>
  }

  return (
    <div className="space-y-3 pb-4">
      <Label htmlFor="raw-properties">server.properties</Label>
      <Textarea
        id="raw-properties"
        value={content}
        onChange={(e) => setContent(e.target.value)}
        className="font-mono text-xs min-h-80"
        spellCheck={false}
        placeholder={savedContent === null ? 'The file is created on the first start.' : undefined}
      />
      <p className="text-xs text-muted-foreground">
        Comments and key order are kept. RCON settings are managed by Allay and are not shown here.
      </p>
      <div className="flex gap-2">
        <Button onClick={handleSave} disabled={!hasChanges || updateRaw.isPending}>
          {updateRaw.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save'}
        </Button>
        <Button variant="outline" onClick={() => setContent(savedContent ?? '')} disabled={!hasChanges}>
          Discard
        </Button>
      </div>
    </div>
  )
}
