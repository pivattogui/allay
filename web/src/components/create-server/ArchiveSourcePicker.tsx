import { FileArchive } from 'lucide-react'
import { ImportDropZone } from '@/components/backups/ImportDropZone'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Progress } from '@/components/ui/progress'
import { RadioCard } from '@/components/ui/radio-card'
import type { ImportAnalysis, ImportSelection } from '@/lib/api'
import { formatBytes } from '@/lib/format'

export type ArchivePreset = NonNullable<ImportSelection['preset']>

interface ArchiveSourcePickerProps {
  analysis: ImportAnalysis | null
  fileName: string | null
  uploadProgress: number | null
  preset: ArchivePreset
  onPresetChange: (preset: ArchivePreset) => void
  onFileSelected: (file: File) => void
  onReplaceFile: () => void
  disabled?: boolean
}

const DETECTED_TYPE_LABELS: Record<ImportAnalysis['detectedType'], string> = {
  'world-only': 'World only',
  'full-backup': 'Full server backup',
  mixed: 'Mixed contents',
}

const PRESET_OPTIONS: { value: ArchivePreset; title: string; description: string }[] = [
  { value: 'world-only', title: 'World only', description: 'Configs start fresh' },
  { value: 'world-configs', title: 'World and configs', description: 'Also server.properties and plugin configs' },
  { value: 'all-except-jars', title: 'Everything but JARs', description: 'Also plugins, whitelist and ops' },
]

export function ArchiveSourcePicker({
  analysis,
  fileName,
  uploadProgress,
  preset,
  onPresetChange,
  onFileSelected,
  onReplaceFile,
  disabled,
}: ArchiveSourcePickerProps) {
  if (uploadProgress !== null) {
    return (
      <div className="flex flex-col gap-3" aria-live="polite">
        <div className="flex items-center gap-3 rounded-card border border-border bg-well px-4 py-3">
          <Icon glyph={FileArchive} className="text-muted" />
          <p className="min-w-0 truncate font-mono text-13 text-text">{fileName}</p>
        </div>
        <Progress value={uploadProgress} label="Upload progress" />
        <p className="text-13 text-muted">
          {uploadProgress < 100 ? `Uploading… ${uploadProgress}%` : 'Analyzing contents…'}
        </p>
      </div>
    )
  }

  if (!analysis) {
    return <ImportDropZone onFileSelected={onFileSelected} uploadProgress={null} disabled={disabled} />
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3 rounded-card border border-border bg-well px-4 py-3">
        <Icon glyph={FileArchive} className="text-muted" />
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="min-w-0 truncate font-mono text-13 text-text">{fileName}</p>
          <p className="text-13 text-muted">
            {DETECTED_TYPE_LABELS[analysis.detectedType]} · {formatBytes(analysis.totalSize)}
          </p>
        </div>
        <Button variant="ghost" onClick={onReplaceFile} disabled={disabled}>
          Replace
        </Button>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-13 font-medium text-text-2">What to bring over</legend>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[repeat(3,minmax(0,1fr))]">
          {PRESET_OPTIONS.map((option) => (
            <RadioCard
              key={option.value}
              name="archive-preset"
              value={option.value}
              checked={preset === option.value}
              onSelect={(value) => onPresetChange(value as ArchivePreset)}
              title={option.title}
              description={option.description}
              disabled={disabled}
            />
          ))}
        </div>
      </fieldset>
    </div>
  )
}
