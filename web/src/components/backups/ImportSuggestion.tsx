import { FileArchive, Globe, Package, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DialogBody, DialogFooter } from '@/components/ui/dialog'
import { Icon } from '@/components/ui/icon'
import type { ImportAnalysis } from '@/lib/api'
import { formatBytes } from '@/lib/format'

interface ImportSuggestionProps {
  analysis: ImportAnalysis
  fileName?: string
  onAcceptPreset: () => void
  onManualSelect: () => void
  loading?: boolean
}

const TYPE_CONFIG = {
  'world-only': {
    icon: Globe,
    title: 'Minecraft world detected',
    getDescription: (a: ImportAnalysis) => {
      const names = a.categories.world.map((w) => w.replace(/\/$/, ''))
      const head = names.slice(0, 3).join(', ')
      const rest = names.length - 3
      return `Contains world data: ${head}${rest > 0 ? `, +${rest} more` : ''}`
    },
  },
  'full-backup': {
    icon: Package,
    title: 'Full server backup detected',
    getDescription: (a: ImportAnalysis) => {
      const parts: string[] = []
      if (a.categories.world.length > 0) parts.push('world')
      if (a.categories.configs.length > 0) parts.push(`${a.categories.configs.length} configs`)
      if (a.categories.plugins.length > 0) parts.push('plugins')
      return `Contains: ${parts.join(', ')}`
    },
  },
  mixed: {
    icon: FileArchive,
    title: 'Archive contents',
    getDescription: (a: ImportAnalysis) => {
      const total =
        a.categories.world.length +
        a.categories.configs.length +
        a.categories.plugins.length +
        a.categories.jars.length +
        a.categories.other.length
      return `${total} items detected — manual selection required`
    },
  },
} as const

const PRESET_LABELS = {
  'world-only': 'Import world only',
  'world-configs': 'Import world + configs',
  'all-except-jars': 'Import all (except JARs)',
} as const

export function ImportSuggestion({
  analysis,
  fileName,
  onAcceptPreset,
  onManualSelect,
  loading,
}: ImportSuggestionProps) {
  const typeConfig = TYPE_CONFIG[analysis.detectedType]

  return (
    <>
      <DialogBody className="pb-[2.125rem]">
        <div className="flex gap-3 rounded-card border border-border bg-well px-4 pt-4 pb-[1.0625rem]">
          <Icon glyph={typeConfig.icon} size={20} className="mt-0.5 text-text-2" />
          <div className="flex min-w-0 flex-col">
            <p className="text-16 leading-[1.3] font-medium text-text">{typeConfig.title}</p>
            <p className="text-14 text-muted">{typeConfig.getDescription(analysis)}</p>
            <p className="mt-2.5 flex flex-wrap gap-x-6 font-mono text-13 text-muted">
              {fileName && <span className="min-w-0 truncate">{fileName}</span>}
              <span>{formatBytes(analysis.totalSize)}</span>
            </p>
          </div>
        </div>
        <p className="flex items-center gap-2 text-13 text-muted">
          <Icon glyph={ShieldCheck} />A pre-import backup of the current server is created first.
        </p>
      </DialogBody>
      <DialogFooter>
        <Button size="lg" onClick={onManualSelect} disabled={loading}>
          Choose manually
        </Button>
        {analysis.suggestedPreset && (
          <Button variant="primary" size="lg" onClick={onAcceptPreset} isLoading={loading}>
            {PRESET_LABELS[analysis.suggestedPreset]}
          </Button>
        )}
      </DialogFooter>
    </>
  )
}
