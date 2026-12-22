import { ChevronsUpDown, KeyRound, LogOut } from 'lucide-react'
import { useState } from 'react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Icon } from '@/components/ui/icon'
import { useCurrentUser } from '@/hooks/useCurrentUser'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores'
import { ChangePasswordDialog } from './ChangePasswordDialog'

export function AccountMenu({ isCollapsed }: { isCollapsed?: boolean }) {
  const { data: user } = useCurrentUser()
  const logout = useAuthStore((state) => state.logout)
  const [isChangingPassword, setIsChangingPassword] = useState(false)
  const username = user?.username ?? 'Account'

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Account menu for ${username}`}
          className={cn(
            'flex h-10 w-full min-w-0 items-center gap-2.5 rounded-control px-2 text-left transition-colors duration-fast hover:bg-hover data-[state=open]:bg-hover',
            isCollapsed && 'justify-center px-0',
          )}
        >
          <span
            aria-hidden
            className="grid size-6 shrink-0 place-items-center rounded-control border border-border-strong/60 bg-border text-12 font-medium text-text"
          >
            {username.charAt(0).toUpperCase()}
          </span>
          {!isCollapsed && (
            <>
              <span className="min-w-0 flex-1 truncate text-13 font-medium text-text-2">{username}</span>
              <Icon glyph={ChevronsUpDown} emphasis="medium" className="text-faint" />
            </>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="start" className="w-[var(--radix-dropdown-menu-trigger-width)] min-w-52">
          <DropdownMenuItem icon={KeyRound} onSelect={() => setIsChangingPassword(true)}>
            Change password
          </DropdownMenuItem>
          <DropdownMenuItem icon={LogOut} onSelect={logout}>
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ChangePasswordDialog open={isChangingPassword} onOpenChange={setIsChangingPassword} />
    </>
  )
}
