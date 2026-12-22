import { ChevronDown, ChevronRight } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { DialogBody, DialogFooter } from '@/components/ui/dialog'
import { Icon } from '@/components/ui/icon'
import type { ImportAnalysis, ImportSelection } from '@/lib/api'

interface ImportManualSelectionProps {
  analysis: ImportAnalysis
  onConfirm: (selection: ImportSelection) => void
  onBack: () => void
  loading?: boolean
}

type CategoryKey = keyof ImportAnalysis['categories']

const CATEGORY_LABELS: Record<CategoryKey, string> = {
  world: 'World',
  configs: 'Configurations',
  plugins: 'Plugins',
  jars: 'Server JARs',
  logs: 'Logs',
  other: 'Other',
}

const PRESETS: { key: NonNullable<ImportSelection['preset']>; label: string }[] = [
  { key: 'world-only', label: 'World only' },
  { key: 'world-configs', label: 'World + configs' },
  { key: 'all-except-jars', label: 'All except JARs' },
]

function getPresetCategories(preset: NonNullable<ImportSelection['preset']>): CategoryKey[] {
  switch (preset) {
    case 'world-only':
      return ['world']
    case 'world-configs':
      return ['world', 'configs']
    case 'all-except-jars':
      return ['world', 'configs', 'plugins', 'other']
  }
}

export function ImportManualSelection({ analysis, onConfirm, onBack, loading }: ImportManualSelectionProps) {
  const [selectedCategories, setSelectedCategories] = useState<Set<CategoryKey>>(() => {
    if (analysis.suggestedPreset) {
      return new Set(getPresetCategories(analysis.suggestedPreset))
    }
    return new Set<CategoryKey>()
  })
  const [expandedCategories, setExpandedCategories] = useState<Set<CategoryKey>>(new Set())

  const nonEmptyCategories = useMemo(
    () => (Object.keys(analysis.categories) as CategoryKey[]).filter((k) => analysis.categories[k].length > 0),
    [analysis.categories],
  )

  const selectedCount = useMemo(() => {
    let count = 0
    for (const cat of selectedCategories) {
      count += analysis.categories[cat].length
    }
    return count
  }, [selectedCategories, analysis.categories])

  const toggleCategory = useCallback((cat: CategoryKey) => {
    setSelectedCategories((prev) => {
      const next = new Set(prev)
      if (next.has(cat)) {
        next.delete(cat)
      } else {
        next.add(cat)
      }
      return next
    })
  }, [])

  const toggleExpanded = useCallback((cat: CategoryKey) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev)
      if (next.has(cat)) {
        next.delete(cat)
      } else {
        next.add(cat)
      }
      return next
    })
  }, [])

  const applyPreset = useCallback((preset: NonNullable<ImportSelection['preset']>) => {
    setSelectedCategories(new Set(getPresetCategories(preset)))
  }, [])

  const handleConfirm = useCallback(() => {
    const include = [...selectedCategories].flatMap((cat) => analysis.categories[cat])
    onConfirm({ preset: null, include, exclude: [] })
  }, [selectedCategories, analysis.categories, onConfirm])

  return (
    <>
      <DialogBody>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map(({ key, label }) => (
            <Button key={key} onClick={() => applyPreset(key)} disabled={loading}>
              {label}
            </Button>
          ))}
        </div>

        <div className="max-h-64 divide-y divide-border overflow-y-auto overscroll-contain rounded-card border border-border">
          {nonEmptyCategories.map((cat) => (
            <div key={cat}>
              <div className="flex items-center gap-3 px-3 py-2 hover:bg-hover">
                <Checkbox
                  checked={selectedCategories.has(cat)}
                  onCheckedChange={() => toggleCategory(cat)}
                  disabled={loading}
                  aria-label={CATEGORY_LABELS[cat]}
                />
                <button
                  type="button"
                  className="flex flex-1 items-center gap-1.5 rounded-xs text-left text-14"
                  onClick={() => toggleExpanded(cat)}
                  aria-expanded={expandedCategories.has(cat)}
                >
                  <Icon
                    glyph={expandedCategories.has(cat) ? ChevronDown : ChevronRight}
                    size={14}
                    className="text-muted"
                  />
                  <span className="font-medium text-text">{CATEGORY_LABELS[cat]}</span>
                  <span className="font-mono text-12 text-faint">{analysis.categories[cat].length}</span>
                </button>
              </div>
              {expandedCategories.has(cat) && (
                <div className="flex flex-col gap-0.5 pb-2 pl-12">
                  {analysis.categories[cat].map((entry) => (
                    <p key={entry} className="truncate font-mono text-12 text-muted">
                      {entry}
                    </p>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </DialogBody>

      <DialogFooter className="justify-between">
        <p className="font-mono text-13 text-muted">{selectedCount} items selected</p>
        <div className="flex gap-2">
          <Button variant="ghost" size="lg" onClick={onBack} disabled={loading}>
            Back
          </Button>
          <Button
            variant="primary"
            size="lg"
            onClick={handleConfirm}
            disabled={selectedCount === 0}
            isLoading={loading}
          >
            Import selection
          </Button>
        </div>
      </DialogFooter>
    </>
  )
}
