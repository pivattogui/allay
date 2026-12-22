import { CircleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { AllayMark } from '@/components/brand/AllayMark'
import { Icon } from '@/components/ui/icon'

// A screenshot of this app's own console view with a running server, cropped
// to the shell. Retake it when the console's look changes.
const CONSOLE_CAPTURE_SRC = '/auth-console.jpg'

interface AuthLayoutProps {
  title: string
  description?: ReactNode
  children: ReactNode
}

export function AuthLayout({ title, description, children }: AuthLayoutProps) {
  return (
    <div className="flex min-h-dvh bg-bg">
      <div
        aria-hidden
        className="relative hidden w-1/2 shrink-0 overflow-hidden border-r border-border bg-well lg:block"
      >
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(ellipse 70% 45% at 0% 0%, rgb(var(--text) / 0.07), rgb(var(--text) / 0) 70%)',
          }}
        />
        <div className="absolute top-[9.375rem] left-24 w-[105rem] overflow-hidden rounded-panel border border-frame">
          <img src={CONSOLE_CAPTURE_SRC} alt="" className="block w-full" draggable={false} />
        </div>
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: [
              'linear-gradient(to bottom, rgb(var(--well) / 0) 55%, rgb(var(--well)) 97%)',
              'linear-gradient(to right, rgb(var(--well) / 0) 80%, rgb(var(--well) / 0.6) 100%)',
            ].join(','),
          }}
        />
      </div>

      <main className="flex min-w-0 flex-1 items-center justify-center px-6 py-16 lg:items-start lg:pt-[18dvh]">
        <div className="flex w-full max-w-column flex-col">
          <div className="mb-12 flex animate-rise-in items-center gap-2.5">
            <AllayMark size={28} />
            <span className="text-18 font-medium text-text">Allay</span>
          </div>
          <div className="mb-4 flex animate-rise-in flex-col gap-2 [animation-delay:100ms]">
            <h1 className="text-28 font-medium text-text">{title}</h1>
            {description && <p className="text-16 text-muted">{description}</p>}
          </div>
          <div className="animate-rise-in [animation-delay:200ms]">{children}</div>
        </div>
      </main>
    </div>
  )
}

export function AuthError({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="flex animate-rise-in items-start gap-2.5 rounded-control border border-bad-border bg-bad-soft px-3.5 py-3"
    >
      <Icon glyph={CircleAlert} emphasis="medium" className="mt-px text-bad" />
      <p className="text-14 font-medium text-text">{children}</p>
    </div>
  )
}
