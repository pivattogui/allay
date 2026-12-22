import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Page, pageGutter } from '@/components/layout/Page'
import { Lattice } from '@/components/texture/Lattice'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const NOT_FOUND_LATTICE_SEED = 404

export function NotFoundPage() {
  return (
    <Page hasHeaderTexture={false} className="h-full">
      <Lattice variant="field" seed={NOT_FOUND_LATTICE_SEED} className="inset-0 -z-10" />
      <section className={cn('flex flex-col items-start gap-6 pt-[8.3125rem] pb-24', pageGutter)}>
        <p aria-hidden className="mb-[0.1875rem] font-mono text-96 text-border-strong">
          404
        </p>
        <div className="flex flex-col gap-3">
          <h1 className="text-28 font-medium text-text">Nothing at this address</h1>
          <p className="text-16 text-muted">The server may have been deleted, or the link is out of date.</p>
        </div>
        <Button asChild icon={ArrowLeft} className="h-10">
          <Link to="/servers">Back to servers</Link>
        </Button>
      </section>
    </Page>
  )
}
