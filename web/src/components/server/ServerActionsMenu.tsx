import { EllipsisVertical, Skull, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useServerLifecycle } from '@/hooks/useServerLifecycle'
import type { Server } from '@/types/server'
import { DeleteServerDialog } from './DeleteServerDialog'

interface ServerActionsMenuProps {
  server: Server
  /** Bordered in the server header, bare in table rows. */
  variant?: 'secondary' | 'ghost'
  onDeleted?: () => void
}

export function ServerActionsMenu({ server, variant = 'secondary', onDeleted }: ServerActionsMenuProps) {
  const lifecycle = useServerLifecycle(server)
  const [openDialog, setOpenDialog] = useState<'kill' | 'delete' | null>(null)

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant={variant}
            size="icon"
            icon={EllipsisVertical}
            aria-label={`More actions for ${server.name}`}
            onClick={(event) => event.stopPropagation()}
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="flex w-[16.25rem] flex-col gap-1"
          onClick={(event) => event.stopPropagation()}
        >
          <DropdownMenuItem
            icon={Skull}
            tone="danger"
            disabled={!lifecycle.canKill}
            note={lifecycle.canKill ? undefined : 'Not running'}
            onSelect={() => setOpenDialog('kill')}
          >
            Force kill
          </DropdownMenuItem>
          <DropdownMenuItem
            icon={Trash2}
            tone="danger"
            disabled={!lifecycle.canDelete}
            note={lifecycle.canDelete ? undefined : lifecycle.isInstalling ? 'Installing' : 'Stop it first'}
            onSelect={() => setOpenDialog('delete')}
          >
            Delete server
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmDialog
        open={openDialog === 'kill'}
        onOpenChange={(open) => setOpenDialog(open ? 'kill' : null)}
        icon={Skull}
        title={`Force kill ${server.name}?`}
        description={`Kill “${server.name}” immediately? The world is not saved first, so recent progress can be lost. Use this only when the server does not respond to Stop.`}
        confirmLabel="Kill"
        variant="destructive"
        onConfirm={() => {
          lifecycle.kill()
          setOpenDialog(null)
        }}
      />

      <DeleteServerDialog
        serverName={server.name}
        open={openDialog === 'delete'}
        onOpenChange={(open) => setOpenDialog(open ? 'delete' : null)}
        isDeleting={lifecycle.isDeleting}
        onConfirm={() =>
          lifecycle.remove({
            onSuccess: () => {
              setOpenDialog(null)
              onDeleted?.()
            },
          })
        }
      />
    </>
  )
}
