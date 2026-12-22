import {
  Check,
  Download,
  EllipsisVertical,
  File,
  FileText,
  Folder,
  Pencil,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react'
import { type KeyboardEvent, useState } from 'react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Icon } from '@/components/ui/icon'
import { Input } from '@/components/ui/input'
import { formatBytes, formatShortDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { FileEntry } from './FileBrowser'

interface FileTreeProps {
  entries: FileEntry[]
  currentPath: string
  selectedPath: string | null
  onSelect: (entry: FileEntry) => void
  onDelete: (entry: FileEntry) => void
  onRename: (entry: FileEntry, newName: string) => void
  onDownload: (entry: FileEntry) => void
  newFolderName: string | null
  onNewFolderNameChange: (name: string | null) => void
  onNewFolderSubmit: () => void
}

function fileGlyph(entry: FileEntry) {
  if (entry.type === 'directory') return Folder
  if (entry.editable || entry.fileType === 'text' || entry.fileType === 'config') return FileText
  return File
}

export function FileTree({
  entries,
  currentPath,
  selectedPath,
  onSelect,
  onDelete,
  onRename,
  onDownload,
  newFolderName,
  onNewFolderNameChange,
  onNewFolderSubmit,
}: FileTreeProps) {
  const [renamingEntry, setRenamingEntry] = useState<FileEntry | null>(null)
  const [renameValue, setRenameValue] = useState('')

  const handleStartRename = (entry: FileEntry) => {
    setRenamingEntry(entry)
    setRenameValue(entry.name)
  }

  const handleCancelRename = () => {
    setRenamingEntry(null)
    setRenameValue('')
  }

  const handleSubmitRename = () => {
    if (renamingEntry && renameValue.trim()) {
      onRename(renamingEntry, renameValue.trim())
    }
    handleCancelRename()
  }

  const handleKeyDown = (e: KeyboardEvent, submit: () => void, cancel: () => void) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      submit()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      cancel()
    }
  }

  return (
    <ul aria-label="Files" className="flex flex-col py-1">
      {newFolderName !== null && (
        <li className="flex h-10 items-center gap-2 px-4">
          <Icon glyph={Folder} className="text-muted" />
          <Input
            value={newFolderName}
            onChange={(e) => onNewFolderNameChange(e.target.value)}
            onKeyDown={(e) => handleKeyDown(e, onNewFolderSubmit, () => onNewFolderNameChange(null))}
            placeholder="Folder name"
            aria-label="New folder name"
            className="h-7 font-mono text-13"
            autoFocus
          />
          <Button
            variant="ghost"
            size="icon"
            icon={Check}
            className="size-7"
            onClick={onNewFolderSubmit}
            aria-label="Create folder"
          />
          <Button
            variant="ghost"
            size="icon"
            icon={X}
            className="size-7"
            onClick={() => onNewFolderNameChange(null)}
            aria-label="Cancel new folder"
          />
        </li>
      )}

      {entries.map((entry) => {
        const entryPath = currentPath ? `${currentPath}/${entry.name}` : entry.name
        const isSelected = selectedPath === entryPath
        const isRenaming = renamingEntry?.name === entry.name
        const isDirectory = entry.type === 'directory'

        if (isRenaming) {
          return (
            <li key={entry.name} className="flex h-10 items-center gap-2 px-4">
              <Icon glyph={fileGlyph(entry)} className="text-muted" />
              <Input
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                onKeyDown={(e) => handleKeyDown(e, handleSubmitRename, handleCancelRename)}
                aria-label={`New name for ${entry.name}`}
                className="h-7 font-mono text-13"
                autoFocus
              />
              <Button
                variant="ghost"
                size="icon"
                icon={Check}
                className="size-7"
                onClick={handleSubmitRename}
                aria-label="Save name"
              />
              <Button
                variant="ghost"
                size="icon"
                icon={X}
                className="size-7"
                onClick={handleCancelRename}
                aria-label="Cancel rename"
              />
            </li>
          )
        }

        return (
          <li key={entry.name} className="group relative">
            <button
              type="button"
              onClick={() => onSelect(entry)}
              aria-current={isSelected ? 'true' : undefined}
              className={cn(
                'group/row flex h-10 w-full min-w-0 items-center gap-2.5 pr-5 pl-5 text-left transition-colors duration-fast hover:bg-hover',
                isSelected && 'bg-hover',
              )}
            >
              {isSelected && <span aria-hidden className="absolute inset-y-0 left-0 w-0.5 bg-text" />}
              <Icon glyph={fileGlyph(entry)} className={isSelected ? 'text-text' : 'text-muted'} />
              <span
                className={cn(
                  'min-w-0 flex-1 truncate font-mono text-13',
                  entry.editable || isDirectory ? 'text-text' : 'text-muted',
                )}
              >
                {entry.name}
                {isDirectory && '/'}
              </span>
              {entry.sensitive && (
                <>
                  <Icon glyph={TriangleAlert} size={14} className="text-muted" />
                  <span className="sr-only">Sensitive file</span>
                </>
              )}
              <span className="hidden w-16 shrink-0 text-right font-mono text-12 text-faint group-hover/row:text-muted group-aria-[current=true]/row:text-muted sm:block">
                {isDirectory ? '' : formatBytes(entry.size)}
              </span>
              <span className="w-14 shrink-0 text-right font-mono text-12 text-faint group-hover/row:text-muted group-aria-[current=true]/row:text-muted">
                {formatShortDate(entry.modified)}
              </span>
            </button>
            <div className="absolute inset-y-1 right-2 flex items-center rounded-control bg-hover pl-2 opacity-0 transition-opacity duration-fast group-hover:opacity-100 [@media(hover:none)]:opacity-100 focus-within:opacity-100 has-[[data-state=open]]:opacity-100">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    icon={EllipsisVertical}
                    className="size-7"
                    aria-label={`Actions for ${entry.name}`}
                  />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {!isDirectory && (
                    <DropdownMenuItem icon={Download} onSelect={() => onDownload(entry)}>
                      Download
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem icon={Pencil} onSelect={() => handleStartRename(entry)}>
                    Rename
                  </DropdownMenuItem>
                  <DropdownMenuItem icon={Trash2} tone="danger" onSelect={() => onDelete(entry)}>
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
