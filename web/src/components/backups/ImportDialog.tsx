import { FileArchive, LoaderCircle } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Icon } from '@/components/ui/icon'
import { Progress } from '@/components/ui/progress'
import { useAnalyzeImport, useExecuteImport } from '@/hooks/useImport'
import type { ImportAnalysis, ImportSelection } from '@/lib/api'
import { cn } from '@/lib/utils'
import { ImportDropZone } from './ImportDropZone'
import { ImportManualSelection } from './ImportManualSelection'
import { ImportSuggestion } from './ImportSuggestion'

interface ImportDialogProps {
  serverId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  initialFile?: File | null
}

type FlowState = 'upload' | 'analyzing' | 'review' | 'manual' | 'importing'

const steps = [
  { label: 'Upload', states: ['upload'] },
  { label: 'Analyze', states: ['analyzing'] },
  { label: 'Review', states: ['review', 'manual'] },
  { label: 'Import', states: ['importing'] },
] as const satisfies readonly { label: string; states: readonly FlowState[] }[]

export function ImportDialog({ serverId, open, onOpenChange, initialFile }: ImportDialogProps) {
  const [state, setState] = useState<FlowState>('upload')
  const [uploadProgress, setUploadProgress] = useState<number | null>(null)
  const [uploadFile, setUploadFile] = useState<File | null>(null)
  const [analysis, setAnalysis] = useState<ImportAnalysis | null>(null)

  const analyzeMutation = useAnalyzeImport(serverId)
  const executeMutation = useExecuteImport(serverId)

  const reset = useCallback(() => {
    setState('upload')
    setUploadProgress(null)
    setUploadFile(null)
    setAnalysis(null)
  }, [])

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) reset()
      onOpenChange(nextOpen)
    },
    [onOpenChange, reset],
  )

  const handleFileSelected = useCallback(
    async (file: File) => {
      setState('analyzing')
      setUploadFile(file)
      setUploadProgress(0)
      try {
        const result = await analyzeMutation.mutateAsync({
          file,
          onProgress: setUploadProgress,
        })
        setAnalysis(result)
        setState('review')
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Upload failed')
        reset()
      } finally {
        setUploadProgress(null)
      }
    },
    [analyzeMutation, reset],
  )

  // Auto-trigger analysis when opened with a pre-selected file
  const processedFileRef = useRef<File | null>(null)
  useEffect(() => {
    if (open && initialFile && initialFile !== processedFileRef.current) {
      processedFileRef.current = initialFile
      handleFileSelected(initialFile)
    }
    if (!open) {
      processedFileRef.current = null
    }
  }, [open, initialFile, handleFileSelected])

  const handleExecute = useCallback(
    async (selection: ImportSelection) => {
      if (!analysis) return
      setState('importing')
      try {
        await executeMutation.mutateAsync({
          importId: analysis.importId,
          selection,
        })
        toast.success('Import completed — pre-import backup created')
        handleOpenChange(false)
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Import failed')
        setState('review')
      }
    },
    [analysis, executeMutation, handleOpenChange],
  )

  const handleAcceptPreset = useCallback(() => {
    if (!analysis?.suggestedPreset) return
    handleExecute({ preset: analysis.suggestedPreset, include: [], exclude: [] })
  }, [analysis, handleExecute])

  const activeStep = steps.findIndex((step) => (step.states as readonly FlowState[]).includes(state))

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent width="md">
        <DialogHeader className="pb-[1.125rem]">
          <DialogTitle>Import archive</DialogTitle>
          <DialogDescription className="sr-only">
            {state === 'upload' && 'Upload a world or server backup archive'}
            {state === 'analyzing' && 'Uploading and analyzing...'}
            {state === 'review' && 'Review detected contents'}
            {state === 'manual' && 'Select what to import'}
            {state === 'importing' && 'Importing...'}
          </DialogDescription>
          <ol aria-label="Import steps" className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1">
            {steps.map((step, index) => (
              <li
                key={step.label}
                aria-current={index === activeStep ? 'step' : undefined}
                className={cn(
                  'flex items-baseline gap-1.5 text-13',
                  index === activeStep ? 'font-medium text-text' : 'text-muted',
                )}
              >
                <span className="font-mono text-12 text-faint">{index + 1}</span>
                {step.label}
              </li>
            ))}
          </ol>
        </DialogHeader>

        <div className="border-t border-border">
          {state === 'upload' && (
            <DialogBody>
              <ImportDropZone onFileSelected={handleFileSelected} uploadProgress={null} />
            </DialogBody>
          )}

          {state === 'analyzing' && (
            <DialogBody>
              <div className="flex items-center gap-3 rounded-card border border-border bg-well px-4 py-3">
                <Icon glyph={FileArchive} className="text-muted" />
                <p className="min-w-0 truncate font-mono text-13 text-text">{uploadFile?.name}</p>
              </div>
              <Progress value={uploadProgress ?? 0} label="Upload progress" />
              <p className="text-13 text-muted">
                {(uploadProgress ?? 0) < 100 ? `Uploading... ${uploadProgress ?? 0}%` : 'Analyzing contents...'}
              </p>
            </DialogBody>
          )}

          {state === 'review' && analysis && (
            <ImportSuggestion
              analysis={analysis}
              fileName={uploadFile?.name}
              onAcceptPreset={handleAcceptPreset}
              onManualSelect={() => setState('manual')}
              loading={executeMutation.isPending}
            />
          )}

          {state === 'manual' && analysis && (
            <ImportManualSelection
              analysis={analysis}
              onConfirm={handleExecute}
              onBack={() => setState('review')}
              loading={executeMutation.isPending}
            />
          )}

          {state === 'importing' && (
            <DialogBody className="flex-row items-center gap-3 py-8">
              <Icon glyph={LoaderCircle} className="animate-spin text-muted" />
              <p className="text-14 text-text-2">Creating pre-import backup and extracting files...</p>
            </DialogBody>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
