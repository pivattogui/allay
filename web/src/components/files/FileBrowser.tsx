import { FileText, FolderOpen, FolderPlus, RefreshCw, Upload } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { ImportDialog } from '@/components/backups/ImportDialog'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { ErrorState } from '@/components/shared/ErrorState'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Skeleton } from '@/components/ui/skeleton'
import { Tooltip } from '@/components/ui/tooltip'
import { getAuthHeaders } from '@/lib/api'
import { backendFetch as fetch } from '@/lib/backend'
import { FileBreadcrumb } from './FileBreadcrumb'
import { FileEditor } from './FileEditor'
import { FileTree } from './FileTree'
import { FileUploader } from './FileUploader'

export interface FileEntry {
  name: string
  type: 'file' | 'directory'
  size: number
  modified: string
  extension?: string
  editable?: boolean
  sensitive?: boolean
  fileType?: 'text' | 'config' | 'image' | 'archive' | 'binary'
}

interface FileBrowserProps {
  serverId: string
  serverName: string
  /** Folder to open first, such as `crash-reports` from the crash banner. */
  initialPath?: string
}

interface OpenFile {
  path: string
  entry: FileEntry
}

export function FileBrowser({ serverId, serverName, initialPath = '' }: FileBrowserProps) {
  const [currentPath, setCurrentPath] = useState(initialPath)
  const [entries, setEntries] = useState<FileEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState<string | null>(null)
  const [selectedFile, setSelectedFile] = useState<OpenFile | null>(null)
  const [editorContent, setEditorContent] = useState<string | null>(null)
  const [savedContent, setSavedContent] = useState('')
  const [editorLoading, setEditorLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [newFolderName, setNewFolderName] = useState<string | null>(null)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [importFile, setImportFile] = useState<File | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<FileEntry | null>(null)
  const [discardCallback, setDiscardCallback] = useState<(() => void) | null>(null)

  const isModified = editorContent !== null && editorContent !== savedContent

  const fetchEntries = useCallback(
    async (path: string = '') => {
      setLoading(true)
      try {
        const res = await fetch(`/api/servers/${serverId}/files/list`, {
          method: 'POST',
          headers: {
            ...getAuthHeaders(),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ path }),
        })

        if (res.ok) {
          const data = await res.json()
          setEntries(data.entries || [])
          setCurrentPath(data.path === '/' ? '' : data.path)
          setListError(null)
        } else {
          const err = await res.json()
          setListError(err.error || 'Failed to load files')
        }
      } catch (_err) {
        setListError('Failed to load files')
      } finally {
        setLoading(false)
      }
    },
    [serverId],
  )

  useEffect(() => {
    fetchEntries(currentPath)
  }, [fetchEntries, currentPath])

  const discardAndDo = (action: () => void) => {
    if (isModified) {
      setDiscardCallback(() => action)
      return
    }
    action()
  }

  const closeEditor = () => {
    setSelectedFile(null)
    setEditorContent(null)
    setSavedContent('')
  }

  const handleNavigate = (path: string) => {
    discardAndDo(() => {
      closeEditor()
      setCurrentPath(path)
    })
  }

  const openFile = async (entry: FileEntry) => {
    const filePath = currentPath ? `${currentPath}/${entry.name}` : entry.name
    setSelectedFile({ path: filePath, entry })
    setEditorLoading(true)

    try {
      const res = await fetch(`/api/servers/${serverId}/files/read/${filePath}`, {
        headers: getAuthHeaders(),
      })

      if (res.ok) {
        const data = await res.json()
        if (data.tooLarge) {
          toast.error('File is too large to edit (max 1MB)')
          closeEditor()
        } else if (data.content === null) {
          toast.info(data.message || 'Cannot edit this file')
          closeEditor()
        } else {
          setEditorContent(data.content)
          setSavedContent(data.content)
        }
      } else {
        const err = await res.json()
        toast.error(err.error || 'Failed to read file')
        closeEditor()
      }
    } catch (_err) {
      toast.error('Failed to read file')
      closeEditor()
    } finally {
      setEditorLoading(false)
    }
  }

  const handleSelect = (entry: FileEntry) => {
    if (entry.type === 'directory') {
      const newPath = currentPath ? `${currentPath}/${entry.name}` : entry.name
      handleNavigate(newPath)
      return
    }

    if (!entry.editable) {
      toast.info('This file type cannot be edited. Use download instead.')
      return
    }

    discardAndDo(() => openFile(entry))
  }

  const handleSave = async () => {
    if (!selectedFile || editorContent === null) return

    setIsSaving(true)
    try {
      const res = await fetch(`/api/servers/${serverId}/files/write/${selectedFile.path}`, {
        method: 'PUT',
        headers: {
          ...getAuthHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ content: editorContent }),
      })

      if (res.ok) {
        toast.success('File saved')
        setSavedContent(editorContent)
        fetchEntries(currentPath)
      } else {
        const err = await res.json()
        toast.error(err.error || 'Failed to save file')
      }
    } catch (_err) {
      toast.error('Failed to save file')
    } finally {
      setIsSaving(false)
    }
  }

  const executeDelete = async (entry: FileEntry) => {
    const itemPath = currentPath ? `${currentPath}/${entry.name}` : entry.name

    try {
      const res = await fetch(`/api/servers/${serverId}/files/${itemPath}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      })

      if (res.ok) {
        toast.success(`${entry.type === 'directory' ? 'Folder' : 'File'} deleted`)
        if (selectedFile?.path === itemPath) closeEditor()
        fetchEntries(currentPath)
      } else {
        const err = await res.json()
        toast.error(err.error || 'Failed to delete')
      }
    } catch (_err) {
      toast.error('Failed to delete')
    }
  }

  const handleRename = async (entry: FileEntry, newName: string) => {
    if (newName === entry.name || !newName.trim()) return

    const oldPath = currentPath ? `${currentPath}/${entry.name}` : entry.name
    const newPath = currentPath ? `${currentPath}/${newName}` : newName

    try {
      const res = await fetch(`/api/servers/${serverId}/files/rename`, {
        method: 'POST',
        headers: {
          ...getAuthHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ oldPath, newPath }),
      })

      if (res.ok) {
        toast.success('Renamed successfully')
        if (selectedFile?.path === oldPath) {
          setSelectedFile({ path: newPath, entry: { ...selectedFile.entry, name: newName } })
        }
        fetchEntries(currentPath)
      } else {
        const err = await res.json()
        toast.error(err.error || 'Failed to rename')
      }
    } catch (_err) {
      toast.error('Failed to rename')
    }
  }

  const handleDownload = async (entry: FileEntry) => {
    const filePath = currentPath ? `${currentPath}/${entry.name}` : entry.name

    try {
      const res = await fetch(`/api/servers/${serverId}/files/download/${filePath}`, {
        method: 'POST',
        headers: getAuthHeaders(),
      })

      if (res.ok) {
        const { downloadPath } = (await res.json()) as { downloadPath: string }
        const a = document.createElement('a')
        a.href = downloadPath
        a.download = entry.name
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
      } else {
        const err = await res.json()
        toast.error(err.error || 'Failed to download')
      }
    } catch (_err) {
      toast.error('Failed to download')
    }
  }

  const handleCreateFolder = async () => {
    if (!newFolderName?.trim()) {
      setNewFolderName(null)
      return
    }

    const folderPath = currentPath ? `${currentPath}/${newFolderName}` : newFolderName

    try {
      const res = await fetch(`/api/servers/${serverId}/files/mkdir/${folderPath}`, {
        method: 'POST',
        headers: getAuthHeaders(),
      })

      if (res.ok) {
        toast.success('Folder created')
        setNewFolderName(null)
        fetchEntries(currentPath)
      } else {
        const err = await res.json()
        toast.error(err.error || 'Failed to create folder')
      }
    } catch (_err) {
      toast.error('Failed to create folder')
    }
  }

  return (
    <div className="grid min-h-[32rem] flex-1 grid-cols-1 gap-4 lg:grid-cols-[minmax(18rem,26rem)_minmax(0,1fr)]">
      <section
        aria-label="Server files"
        className="flex min-h-80 min-w-0 flex-col overflow-hidden rounded-card border border-border bg-panel"
      >
        <div className="flex h-[3.25rem] shrink-0 items-center gap-2 border-b border-border pr-2 pl-5">
          <div className="min-w-0 flex-1">
            <FileBreadcrumb rootLabel={serverName} path={currentPath} onNavigate={handleNavigate} />
          </div>
          <Tooltip content="Upload files">
            <Button
              variant="ghost"
              size="icon"
              icon={Upload}
              onClick={() => setUploadOpen(true)}
              aria-label="Upload files"
            />
          </Tooltip>
          <Tooltip content="New folder">
            <Button
              variant="ghost"
              size="icon"
              icon={FolderPlus}
              onClick={() => setNewFolderName('')}
              disabled={newFolderName !== null}
              aria-label="New folder"
            />
          </Tooltip>
          <Tooltip content="Refresh">
            <Button
              variant="ghost"
              size="icon"
              icon={RefreshCw}
              onClick={() => fetchEntries(currentPath)}
              isLoading={loading}
              aria-label="Refresh"
            />
          </Tooltip>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {loading && entries.length === 0 ? (
            <div role="status" aria-label="Loading files" className="flex flex-col gap-3 p-5">
              {['a', 'b', 'c', 'd', 'e', 'f'].map((key) => (
                <Skeleton key={key} className="h-4 w-full" />
              ))}
            </div>
          ) : listError ? (
            <div className="p-4">
              <ErrorState
                title="Couldn’t load this folder"
                description={listError}
                onRetry={() => fetchEntries(currentPath)}
              />
            </div>
          ) : entries.length === 0 && newFolderName === null ? (
            <div className="flex flex-col items-start gap-1 px-5 py-6">
              <Icon glyph={FolderOpen} className="mb-2 text-muted" />
              <p className="text-14 font-medium text-text">Empty folder</p>
              <p className="text-13 text-muted">This folder has no files or subfolders</p>
            </div>
          ) : (
            <FileTree
              entries={entries}
              currentPath={currentPath}
              selectedPath={selectedFile?.path || null}
              onSelect={handleSelect}
              onDelete={setDeleteTarget}
              onRename={handleRename}
              onDownload={handleDownload}
              newFolderName={newFolderName}
              onNewFolderNameChange={setNewFolderName}
              onNewFolderSubmit={handleCreateFolder}
            />
          )}
        </div>
      </section>

      <div className="flex min-h-80 min-w-0 flex-col overflow-hidden rounded-card border border-border bg-well">
        {editorLoading ? (
          <div role="status" aria-label="Loading file" className="flex flex-col gap-3 p-5">
            <Skeleton className="h-5 w-48" />
            {['a', 'b', 'c', 'd'].map((key) => (
              <Skeleton key={key} className="h-4 w-2/3" />
            ))}
          </div>
        ) : selectedFile && editorContent !== null ? (
          <FileEditor
            filePath={selectedFile.path}
            fileName={selectedFile.entry.name}
            serverName={serverName}
            content={editorContent}
            savedContent={savedContent}
            sensitive={selectedFile.entry.sensitive}
            onChange={setEditorContent}
            onSave={handleSave}
            onDiscard={() => setEditorContent(savedContent)}
            onClose={() => discardAndDo(closeEditor)}
            isModified={isModified}
            isSaving={isSaving}
          />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
            <Icon glyph={FileText} size={20} className="text-faint" />
            <p className="text-14 text-muted">Select a file to edit</p>
          </div>
        )}
      </div>

      <FileUploader
        serverId={serverId}
        currentPath={currentPath}
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        onUploadComplete={() => fetchEntries(currentPath)}
        onArchiveDetected={(file) => {
          setUploadOpen(false)
          setImportFile(file)
          setImportOpen(true)
        }}
      />

      <ImportDialog
        serverId={serverId}
        open={importOpen}
        onOpenChange={(open) => {
          setImportOpen(open)
          if (!open) setImportFile(null)
        }}
        initialFile={importFile}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        title={`Delete ${deleteTarget?.type === 'directory' ? 'folder' : 'file'}?`}
        description={`Are you sure you want to delete “${deleteTarget?.name}”? This cannot be undone.`}
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={() => {
          if (deleteTarget) executeDelete(deleteTarget)
          setDeleteTarget(null)
        }}
      />

      <ConfirmDialog
        open={!!discardCallback}
        onOpenChange={(open) => {
          if (!open) setDiscardCallback(null)
        }}
        title="Unsaved Changes"
        description="You have unsaved changes. Discard them?"
        confirmLabel="Discard"
        variant="destructive"
        onConfirm={() => {
          setEditorContent(savedContent)
          discardCallback?.()
          setDiscardCallback(null)
        }}
      />
    </div>
  )
}
