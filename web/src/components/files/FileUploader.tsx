import { CircleAlert, CircleCheck, File, Upload, X } from 'lucide-react'
import { useCallback, useId, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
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
import { getAuthHeaders } from '@/lib/api'
import { formatBytes } from '@/lib/format'
import { cn } from '@/lib/utils'

const ARCHIVE_EXTENSIONS = ['.zip', '.tar.gz', '.tgz']

function isArchiveFile(file: File): boolean {
  const name = file.name.toLowerCase()
  return ARCHIVE_EXTENSIONS.some((ext) => name.endsWith(ext))
}

interface FileUploaderProps {
  serverId: string
  currentPath: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onUploadComplete: () => void
  onArchiveDetected?: (file: File) => void
}

interface UploadFile {
  // Items are removed by position, so the index cannot serve as a React key.
  id: string
  file: File
  status: 'pending' | 'uploading' | 'success' | 'error'
  progress?: number
  error?: string
}

function encodedFilePath(path: string): string {
  return path
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/')
}

export function FileUploader({
  serverId,
  currentPath,
  open,
  onOpenChange,
  onUploadComplete,
  onArchiveDetected,
}: FileUploaderProps) {
  const [files, setFiles] = useState<UploadFile[]>([])
  const [isDragging, setIsDragging] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const inputId = useId()

  const addFiles = useCallback(
    (newFiles: File[]) => {
      // If a single archive file is dropped, redirect to import flow
      if (newFiles.length === 1 && isArchiveFile(newFiles[0]) && onArchiveDetected) {
        onArchiveDetected(newFiles[0])
        return
      }

      const uploadFiles: UploadFile[] = newFiles.map((file) => ({
        id: crypto.randomUUID(),
        file,
        status: 'pending' as const,
      }))
      setFiles((prev) => [...prev, ...uploadFiles])
    },
    [onArchiveDetected],
  )

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
  }, [])

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      e.stopPropagation()
      setIsDragging(false)

      const droppedFiles = Array.from(e.dataTransfer.files)
      addFiles(droppedFiles)
    },
    [addFiles],
  )

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files) {
        const selectedFiles = Array.from(e.target.files)
        addFiles(selectedFiles)
        e.target.value = ''
      }
    },
    [addFiles],
  )

  const removeFile = (id: string) => {
    setFiles((prev) => prev.filter((item) => item.id !== id))
  }

  const clearFiles = () => {
    setFiles([])
  }

  const handleUpload = async () => {
    if (files.length === 0) return

    setIsUploading(true)
    let uploadedCount = 0

    for (const [index, { file }] of files.entries()) {
      setFiles((prev) =>
        prev.map((item, itemIndex) =>
          itemIndex === index ? { ...item, status: 'uploading', progress: 0, error: undefined } : item,
        ),
      )

      try {
        await uploadFile(file, index)
        uploadedCount += 1
        setFiles((prev) =>
          prev.map((item, itemIndex) => (itemIndex === index ? { ...item, status: 'success', progress: 100 } : item)),
        )
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Upload failed'
        setFiles((prev) =>
          prev.map((item, itemIndex) => (itemIndex === index ? { ...item, status: 'error', error: message } : item)),
        )
      }
    }

    setIsUploading(false)
    if (uploadedCount > 0) onUploadComplete()

    if (uploadedCount === files.length) {
      toast.success(`Uploaded ${uploadedCount} file(s)`)
      setTimeout(() => {
        onOpenChange(false)
        clearFiles()
      }, 1000)
    } else {
      toast.error(`Failed to upload ${files.length - uploadedCount} file(s)`)
    }
  }

  const uploadFile = (file: File, index: number): Promise<void> =>
    new Promise((resolve, reject) => {
      const target = encodedFilePath([currentPath, file.name].filter(Boolean).join('/'))
      const xhr = new XMLHttpRequest()

      xhr.upload.addEventListener('progress', (event) => {
        if (!event.lengthComputable) return
        const progress = Math.round((event.loaded / event.total) * 100)
        setFiles((prev) => prev.map((item, itemIndex) => (itemIndex === index ? { ...item, progress } : item)))
      })
      xhr.addEventListener('load', () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve()
          return
        }

        try {
          const response = JSON.parse(xhr.responseText) as { error?: string }
          reject(new Error(response.error || 'Upload failed'))
        } catch {
          reject(new Error('Upload failed'))
        }
      })
      xhr.addEventListener('error', () => reject(new Error('Network error')))
      xhr.addEventListener('abort', () => reject(new Error('Upload cancelled')))

      xhr.open('PUT', `/api/servers/${serverId}/files/upload/${target}`)
      new Headers(getAuthHeaders()).forEach((value, key) => {
        xhr.setRequestHeader(key, value)
      })
      xhr.setRequestHeader('Content-Type', 'application/octet-stream')
      xhr.send(file)
    })

  const handleClose = () => {
    if (!isUploading) {
      onOpenChange(false)
      clearFiles()
    }
  }

  const pendingCount = files.filter((f) => f.status === 'pending').length
  const totalSize = files.reduce((acc, f) => acc + f.file.size, 0)

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent width="md">
        <DialogHeader icon={Upload}>
          <DialogTitle>Upload Files</DialogTitle>
          <DialogDescription>
            Uploading to <code className="font-mono text-13 text-text-2">/{currentPath || ''}</code>
          </DialogDescription>
        </DialogHeader>

        <DialogBody>
          <label
            htmlFor={inputId}
            className={cn(
              'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-card border border-dashed p-8 text-center transition-colors duration-fast',
              isDragging ? 'border-text bg-hover' : 'border-border-strong bg-well hover:bg-hover',
              isUploading && 'pointer-events-none opacity-50',
              'has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-text',
            )}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          >
            <Icon glyph={Upload} size={20} className="text-muted" />
            <span className="text-14 font-medium text-text">Drag and drop files here, or browse</span>
            <span className="text-13 text-muted">A single .zip or .tar.gz opens the import flow instead.</span>
            <input
              id={inputId}
              type="file"
              multiple
              onChange={handleFileSelect}
              className="sr-only"
              disabled={isUploading}
            />
          </label>

          {files.length > 0 && (
            <ul className="flex max-h-48 flex-col gap-1 overflow-y-auto overscroll-contain">
              {files.map((item) => (
                <li key={item.id} className="flex items-center gap-3 rounded-control bg-well px-3 py-2">
                  <Icon glyph={File} className="text-muted" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-13 text-text">{item.file.name}</p>
                    <p className="font-mono text-12 text-faint">{formatBytes(item.file.size)}</p>
                  </div>
                  {item.status === 'pending' && (
                    <Button
                      variant="ghost"
                      size="icon"
                      icon={X}
                      className="size-7"
                      onClick={() => removeFile(item.id)}
                      disabled={isUploading}
                      aria-label={`Remove ${item.file.name}`}
                    />
                  )}
                  {item.status === 'uploading' && (
                    <span className="font-mono text-12 text-text-2 tabular">{item.progress ?? 0}%</span>
                  )}
                  {item.status === 'success' && (
                    <span className="flex items-center gap-1.5 text-12 text-ok">
                      <Icon glyph={CircleCheck} />
                      Uploaded
                    </span>
                  )}
                  {item.status === 'error' && (
                    <span className="flex items-center gap-1.5 text-12 text-bad" title={item.error}>
                      <Icon glyph={CircleAlert} />
                      Failed
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </DialogBody>

        {files.length > 0 && (
          <DialogFooter className="justify-between">
            <p className="font-mono text-13 text-muted">
              {pendingCount} file(s) · {formatBytes(totalSize)}
            </p>
            <div className="flex gap-2">
              <Button variant="ghost" size="lg" onClick={clearFiles} disabled={isUploading}>
                Clear
              </Button>
              <Button
                variant="primary"
                size="lg"
                icon={Upload}
                onClick={handleUpload}
                disabled={pendingCount === 0}
                isLoading={isUploading}
              >
                Upload
              </Button>
            </div>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  )
}
