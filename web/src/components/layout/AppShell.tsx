import * as DialogPrimitive from '@radix-ui/react-dialog'
import { Menu } from 'lucide-react'
import { Suspense, useState } from 'react'
import { Link, Outlet } from 'react-router-dom'
import { AllayMark } from '@/components/brand/AllayMark'
import { Icon } from '@/components/ui/icon'
import { cn } from '@/lib/utils'
import { useUIStore } from '@/stores'
import { Sidebar } from './Sidebar'

export function AppShell() {
  const isCollapsed = useUIStore((state) => state.sidebarCollapsed)
  const toggleSidebar = useUIStore((state) => state.toggleSidebar)
  const [isSheetOpen, setIsSheetOpen] = useState(false)

  return (
    <div className="flex h-dvh flex-col bg-bg md:flex-row">
      <aside
        aria-label="Sidebar"
        className={cn(
          'hidden shrink-0 transition-[width] duration-200 ease-settle md:block',
          isCollapsed ? 'w-sidebar-collapsed' : 'w-sidebar',
        )}
      >
        <Sidebar isCollapsed={isCollapsed} onToggleCollapsed={toggleSidebar} />
      </aside>

      <DialogPrimitive.Root open={isSheetOpen} onOpenChange={setIsSheetOpen}>
        <header className="flex h-12 shrink-0 items-center gap-2 px-3 md:hidden">
          <DialogPrimitive.Trigger
            aria-label="Open navigation"
            className="grid size-9 place-items-center rounded-control text-text-2 hover:bg-hover hover:text-text"
          >
            <Icon glyph={Menu} emphasis="medium" />
          </DialogPrimitive.Trigger>
          <Link to="/servers" className="flex items-center gap-2 rounded-control py-1">
            <AllayMark />
            <span className="text-16 font-medium">Allay</span>
          </Link>
        </header>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-40 overscroll-contain bg-black/70 data-[state=closed]:animate-overlay-out data-[state=open]:animate-overlay-in md:hidden" />
          <DialogPrimitive.Content
            aria-describedby={undefined}
            className="fixed inset-y-0 left-0 z-50 w-[min(18rem,85vw)] overscroll-contain border-r border-border bg-bg data-[state=closed]:animate-sheet-out data-[state=open]:animate-sheet-in md:hidden"
          >
            <DialogPrimitive.Title className="sr-only">Navigation</DialogPrimitive.Title>
            <Sidebar onNavigate={() => setIsSheetOpen(false)} />
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      <main
        id="content"
        className="relative m-2 mt-0 min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain rounded-panel border border-border bg-panel md:mt-2"
      >
        <Suspense fallback={<PanelSpinner />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  )
}

function PanelSpinner() {
  return (
    <div role="status" className="flex h-full items-center justify-center">
      <span className="size-5 animate-spin rounded-full border-2 border-border-strong border-t-text" />
      <span className="sr-only">Loading</span>
    </div>
  )
}
