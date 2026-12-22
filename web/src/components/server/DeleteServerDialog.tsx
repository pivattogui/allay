import { Trash2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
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
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

interface DeleteServerDialogProps {
  serverName: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  isDeleting?: boolean
}

export function DeleteServerDialog({ serverName, open, onOpenChange, onConfirm, isDeleting }: DeleteServerDialogProps) {
  const [typedName, setTypedName] = useState('')
  const inputId = useId()
  const isConfirmed = typedName === serverName

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) setTypedName('')
    onOpenChange(nextOpen)
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (isConfirmed) onConfirm()
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <form onSubmit={handleSubmit}>
          <DialogHeader icon={Trash2} tone="danger">
            <DialogTitle>Delete {serverName}?</DialogTitle>
            <DialogDescription>
              All server data, worlds, and configurations will be permanently lost. Backups in the data directory are
              deleted with it.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="pl-[3.25rem]">
            <div className="flex flex-col gap-2">
              <Label htmlFor={inputId}>Type {serverName} to confirm</Label>
              <Input
                id={inputId}
                value={typedName}
                onChange={(event) => setTypedName(event.target.value)}
                autoComplete="off"
                spellCheck={false}
                isMono
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" size="lg" onClick={() => handleOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" size="lg" disabled={!isConfirmed} isLoading={isDeleting}>
              Delete server
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
