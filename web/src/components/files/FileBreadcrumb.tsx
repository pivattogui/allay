import { Fragment } from 'react'

interface FileBreadcrumbProps {
  rootLabel: string
  path: string
  onNavigate: (path: string) => void
}

export function FileBreadcrumb({ rootLabel, path, onNavigate }: FileBreadcrumbProps) {
  const segments = path ? path.split('/').filter(Boolean) : []
  const crumbs = [
    { label: rootLabel, path: '' },
    ...segments.map((segment, index) => ({
      label: segment,
      path: segments.slice(0, index + 1).join('/'),
    })),
  ]

  return (
    <nav aria-label="Folder" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1 font-mono text-14">
        {crumbs.map((crumb, index) => {
          const isCurrent = index === crumbs.length - 1
          return (
            <Fragment key={crumb.path || '/'}>
              {index > 0 && (
                <li aria-hidden className="text-faint">
                  /
                </li>
              )}
              <li className="min-w-0">
                {isCurrent ? (
                  <span aria-current="location" className="block truncate text-text">
                    {crumb.label}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate(crumb.path)}
                    className="block max-w-36 truncate rounded-xs text-muted transition-colors duration-fast hover:text-text"
                  >
                    {crumb.label}
                  </button>
                )}
              </li>
            </Fragment>
          )
        })}
      </ol>
    </nav>
  )
}
