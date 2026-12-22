import { Upload } from 'lucide-react'
import { useCallback, useId, useState } from 'react'
import { Icon } from '@/components/ui/icon'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'

interface ImportDropZoneProps {
  onFileSelected: (file: File) => void
  uploadProgress: number | null
  disabled?: boolean
}

const ACCEPTED_TYPES = ['.zip', '.tar.gz', '.tgz']

function isValidFile(file: File): boolean {
  const name = file.name.toLowerCase()
  return ACCEPTED_TYPES.some((ext) => name.endsWith(ext))
}

export function ImportDropZone({ onFileSelected, uploadProgress, disabled }: ImportDropZoneProps) {
  const [dragOver, setDragOver] = useState(false)
  const inputId = useId()
  const isUploading = uploadProgress !== null
  const isBlocked = disabled || isUploading

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setDragOver(false)
      if (isBlocked) return

      const file = e.dataTransfer.files[0]
      if (file && isValidFile(file)) onFileSelected(file)
    },
    [isBlocked, onFileSelected],
  )

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (file && isValidFile(file)) onFileSelected(file)
      e.target.value = ''
    },
    [onFileSelected],
  )

  return (
    <div className="flex flex-col gap-4">
      <label
        htmlFor={inputId}
        onDragOver={(e) => {
          e.preventDefault()
          if (!isBlocked) setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        className={cn(
          'flex flex-col items-center justify-center gap-3 rounded-card border border-dashed p-10 text-center transition-colors duration-fast',
          dragOver ? 'border-text bg-hover' : 'border-border-strong bg-well hover:bg-hover',
          isBlocked ? 'pointer-events-none opacity-50' : 'cursor-pointer',
          'has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-text',
        )}
      >
        <Icon glyph={Upload} size={20} className="text-muted" />
        <span className="text-14 font-medium text-text">Drop archive here or click to browse</span>
        <span className="font-mono text-12 text-faint">.zip, .tar.gz, .tgz</span>
        <input
          id={inputId}
          type="file"
          accept=".zip,.tar.gz,.tgz"
          className="sr-only"
          onChange={handleFileInput}
          disabled={isBlocked}
        />
      </label>

      {isUploading && <Progress value={uploadProgress} label="Upload progress" />}
    </div>
  )
}
