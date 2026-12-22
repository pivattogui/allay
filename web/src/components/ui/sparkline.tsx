import { useMemo } from 'react'
import { cn } from '@/lib/utils'

interface SparkLineProps {
  data: number[]
  label: string
  width?: number
  height?: number
  className?: string
}

const PADDING = 1.5

export function SparkLine({ data, label, width = 120, height = 22, className }: SparkLineProps) {
  const path = useMemo(() => {
    if (data.length < 2) return null
    const max = Math.max(...data, 1)
    const min = Math.min(...data, 0)
    const range = max - min || 1
    const innerWidth = width - PADDING * 2
    const innerHeight = height - PADDING * 2
    return data
      .map((value, index) => {
        const x = PADDING + (index / (data.length - 1)) * innerWidth
        const y = PADDING + innerHeight - ((value - min) / range) * innerHeight
        return `${index === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`
      })
      .join(' ')
  }, [data, width, height])

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      role="img"
      aria-label={label}
      className={cn('shrink-0 overflow-visible text-text-2', className)}
    >
      {path ? (
        <path d={path} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" />
      ) : (
        <line x1={0} x2={width} y1={height / 2} y2={height / 2} className="stroke-border" strokeWidth={1} />
      )}
    </svg>
  )
}
