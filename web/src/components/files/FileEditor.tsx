import { Info, Save, TriangleAlert } from 'lucide-react'
import { useCallback, useEffect, useMemo } from 'react'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { Icon } from '@/components/ui/icon'
import { cn } from '@/lib/utils'

// Fixed line box so the gutter, the change highlights and the textarea stay aligned.
const LINE_HEIGHT_REM = 1.5

interface FileEditorProps {
  filePath: string
  fileName: string
  serverName: string
  content: string
  /** The content as last loaded or saved, to mark changed lines. */
  savedContent: string
  sensitive?: boolean
  onChange: (content: string) => void
  onSave: () => void
  onDiscard: () => void
  isModified: boolean
  isSaving: boolean
}

export function FileEditor({
  filePath,
  fileName,
  serverName,
  content,
  savedContent,
  sensitive,
  onChange,
  onSave,
  onDiscard,
  isModified,
  isSaving,
}: FileEditorProps) {
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault()
        if (isModified && !isSaving) {
          onSave()
        }
      }
    },
    [isModified, isSaving, onSave],
  )

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleKeyDown])

  // Warn before leaving with unsaved changes
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isModified) {
        e.preventDefault()
        e.returnValue = ''
      }
    }

    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [isModified])

  const lines = useMemo(() => content.split('\n'), [content])
  const changedLines = useMemo(() => {
    const savedLines = savedContent.split('\n')
    return new Set(lines.flatMap((line, index) => (line !== savedLines[index] ? [index] : [])))
  }, [lines, savedContent])
  const isKeyValueFile = /\.(properties|cfg|ini|env)$/i.test(fileName)
  const longestLine = useMemo(() => lines.reduce((max, line) => Math.max(max, line.length), 0), [lines])

  return (
    <section aria-label={`Editing ${filePath}`} className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex h-[3.25rem] shrink-0 items-center gap-3 border-b border-border pr-2 pl-5">
        <h2 className="min-w-0 truncate font-mono text-14 text-text" title={filePath}>
          {fileName}
        </h2>
        {isModified && <Chip tone="pending">Unsaved changes</Chip>}
        {sensitive && (
          <Chip className="gap-1.5">
            <Icon glyph={TriangleAlert} size={12} />
            Sensitive
          </Chip>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {isModified && (
            <Button variant="ghost" onClick={onDiscard} disabled={isSaving}>
              Discard
            </Button>
          )}
          <Button variant="primary" icon={Save} onClick={onSave} disabled={!isModified} isLoading={isSaving}>
            Save
          </Button>
        </div>
      </div>

      <div className="relative min-h-0 flex-1 overflow-auto overscroll-contain py-4 has-[textarea:focus-visible]:outline has-[textarea:focus-visible]:outline-1 has-[textarea:focus-visible]:-outline-offset-1 has-[textarea:focus-visible]:outline-border-strong">
        <div className="relative flex min-w-full font-mono text-13" style={{ lineHeight: `${LINE_HEIGHT_REM}rem` }}>
          {[...changedLines].map((index) => (
            <span
              key={index}
              aria-hidden
              className="absolute inset-x-0 border-l-2 border-text bg-hover"
              style={{ top: `${index * LINE_HEIGHT_REM}rem`, height: `${LINE_HEIGHT_REM}rem` }}
            />
          ))}
          <div aria-hidden className="relative w-[4.25rem] shrink-0 select-none pr-5 text-right text-faint tabular">
            {lines.map((_, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: line numbers are positions
              <div key={index} className={cn(changedLines.has(index) && 'text-muted')}>
                {index + 1}
              </div>
            ))}
          </div>
          <div className="relative min-w-0 flex-1">
            <div aria-hidden className="pointer-events-none absolute inset-0 pr-6 whitespace-pre text-text-2">
              {lines.map((line, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: lines are positions
                <div key={index} style={{ height: `${LINE_HEIGHT_REM}rem` }}>
                  {isKeyValueFile ? <KeyValueLine line={line} /> : line}
                </div>
              ))}
            </div>
            <textarea
              value={content}
              onChange={(e) => onChange(e.target.value)}
              aria-label={`Contents of ${fileName}`}
              spellCheck={false}
              wrap="off"
              placeholder="Empty file"
              // The text is drawn by the toned layer underneath; the textarea keeps caret, selection and input.
              className="relative block resize-none overflow-hidden bg-transparent pr-6 text-transparent caret-text placeholder:text-faint focus-visible:outline-none"
              style={{
                height: `${lines.length * LINE_HEIGHT_REM}rem`,
                width: `max(100%, ${longestLine + 4}ch)`,
                lineHeight: `${LINE_HEIGHT_REM}rem`,
              }}
            />
          </div>
        </div>
      </div>

      <div className="flex h-11 shrink-0 items-center gap-2 border-t border-border px-5 text-13 text-muted">
        <Icon glyph={Info} />
        <p className="min-w-0 flex-1 truncate">
          Restart {serverName} to apply {fileName} changes
        </p>
        <span className="shrink-0 font-mono text-12 text-faint">
          {lines.length} {lines.length === 1 ? 'line' : 'lines'}
        </span>
      </div>
    </section>
  )
}

/** `key=value` lines: comments faint, key and separator muted, value in full text color. */
function KeyValueLine({ line }: { line: string }) {
  const trimmed = line.trimStart()
  if (trimmed.startsWith('#') || trimmed.startsWith('!')) return <span className="text-faint">{line}</span>

  const separator = line.indexOf('=')
  if (separator < 0) return line

  return (
    <>
      <span className="text-muted">{line.slice(0, separator + 1)}</span>
      <span className="text-text">{line.slice(separator + 1)}</span>
    </>
  )
}
