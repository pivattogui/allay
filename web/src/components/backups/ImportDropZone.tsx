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

const ACCEPTED_EXTENSIONS = ['.zip', '.tar.gz', '.tgz']

const PICKER_ACCEPT = '.zip,.tgz,.gz'

function isAcceptedArchive(file: File): boolean {
  const name = file.name.toLowerCase()
  return ACCEPTED_EXTENSIONS.some((ext) => name.endsWith(ext))
}

export function ImportDropZone({ onFileSelected, uploadProgress, disabled }: ImportDropZoneProps) {
  const [dragOver, setDragOver] = useState(false)
  const [rejectedFileName, setRejectedFileName] = useState<string | null>(null)
  const inputId = useId()
  const errorId = useId()
  const isUploading = uploadProgress !== null
  const isBlocked = disabled || isUploading

  const selectFile = useCallback(
    (file: File | undefined) => {
      if (!file) return
      if (!isAcceptedArchive(file)) {
        setRejectedFileName(file.name)
        return
      }
      setRejectedFileName(null)
      onFileSelected(file)
    },
    [onFileSelected],
  )

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setDragOver(false)
      if (isBlocked) return

      selectFile(e.dataTransfer.files[0])
    },
    [isBlocked, selectFile],
  )

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      selectFile(e.target.files?.[0])
      e.target.value = ''
    },
    [selectFile],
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
          accept={PICKER_ACCEPT}
          aria-describedby={rejectedFileName ? errorId : undefined}
          className="sr-only"
          onChange={handleFileInput}
          disabled={isBlocked}
        />
      </label>

      {rejectedFileName && (
        <p id={errorId} role="alert" className="text-12 text-bad">
          {rejectedFileName} is not a .zip, .tar.gz or .tgz archive.
        </p>
      )}

      {isUploading && <Progress value={uploadProgress} label="Upload progress" />}
    </div>
  )
}
