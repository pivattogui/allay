import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'

interface SettingsActionsProps {
  hasChanges: boolean
  isSaving: boolean
  onSave: () => void
  onDiscard?: () => void
  saveLabel?: string
}

/** Save and Discard, directly under the fields they apply to. */
export function SettingsActions({
  hasChanges,
  isSaving,
  onSave,
  onDiscard,
  saveLabel = 'Save changes',
}: SettingsActionsProps) {
  return (
    <div className="flex items-center gap-2">
      <Button variant="primary" size="lg" onClick={onSave} disabled={!hasChanges} isLoading={isSaving}>
        {saveLabel}
      </Button>
      {onDiscard && (
        <Button variant="ghost" size="lg" onClick={onDiscard} disabled={!hasChanges || isSaving}>
          Discard
        </Button>
      )}
    </div>
  )
}

interface SwitchRowProps {
  id: string
  label: string
  description: ReactNode
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  disabled?: boolean
}

export function SwitchRow({ id, label, description, checked, onCheckedChange, disabled }: SwitchRowProps) {
  return (
    <div className="flex items-start justify-between gap-6">
      <div className="flex min-w-0 flex-col gap-1">
        <Label htmlFor={id} className="text-14 text-text">
          {label}
        </Label>
        <p className="text-13 text-muted">{description}</p>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} disabled={disabled} className="mt-0.5" />
    </div>
  )
}

export function SettingsGroup({
  title,
  description,
  children,
}: {
  title: string
  description?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h3 className="text-16 font-medium text-text">{title}</h3>
        {description && <p className="text-13 text-muted">{description}</p>}
      </div>
      {children}
    </section>
  )
}
