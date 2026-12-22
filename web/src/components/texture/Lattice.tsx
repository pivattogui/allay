import { useId, useMemo } from 'react'
import { cn } from '@/lib/utils'

// The isometric block lattice from the design file: a fine line grid of 52×30
// diamonds, with filled diamonds clustered by value noise and a few bright
// cells. Generated rather than shipped as an export so each surface can take
// its own seed and the fill follows the panel's real size.

const CELL_HALF_WIDTH = 26
const CELL_HALF_HEIGHT = 15
const NOISE_SCALE = 5

interface LatticeVariant {
  /** Fill opacities by noise band, lowest band first. */
  bands: { threshold: number; opacity: number }[]
  brightOpacity: number
  brightChance: number
  /** Horizontal span (0..1 of the width) where bright cells may appear; text never sits there. */
  brightSpan: [number, number]
  fades: string[]
}

const variants = {
  header: {
    bands: [
      { threshold: 0.5, opacity: 0.04 },
      { threshold: 0.62, opacity: 0.08 },
      { threshold: 0.74, opacity: 0.15 },
    ],
    brightOpacity: 0.45,
    brightChance: 0.1,
    brightSpan: [0.62, 0.82],
    fades: [
      'linear-gradient(to right, rgb(var(--panel)) 0%, rgb(var(--panel) / 0.92) 45%, rgb(var(--panel) / 0.35) 100%)',
      'linear-gradient(to bottom, rgb(var(--panel) / 0) 0%, rgb(var(--panel) / 0.4) 50%, rgb(var(--panel)) 100%)',
    ],
  },
  field: {
    bands: [
      { threshold: 0.52, opacity: 0.04 },
      { threshold: 0.64, opacity: 0.08 },
      { threshold: 0.76, opacity: 0.15 },
    ],
    brightOpacity: 0.45,
    brightChance: 0.06,
    brightSpan: [0.58, 0.95],
    fades: [
      'linear-gradient(to right, rgb(var(--panel)) 0%, rgb(var(--panel) / 0.95) 30%, rgb(var(--panel) / 0.78) 45%, rgb(var(--panel) / 0) 64%)',
      'linear-gradient(to right, rgb(var(--panel) / 0) 85%, rgb(var(--panel) / 0.95) 100%)',
      'linear-gradient(to bottom, rgb(var(--panel) / 0.95) 0%, rgb(var(--panel) / 0) 12%)',
      'linear-gradient(to bottom, rgb(var(--panel) / 0) 85%, rgb(var(--panel)) 100%)',
    ],
  },
} satisfies Record<string, LatticeVariant>

function mulberry32(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hash2(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 2246822519)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

function smoothNoise(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = x - x0
  const fy = y - y0
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const top = hash2(x0, y0, seed) * (1 - sx) + hash2(x0 + 1, y0, seed) * sx
  const bottom = hash2(x0, y0 + 1, seed) * (1 - sx) + hash2(x0 + 1, y0 + 1, seed) * sx
  return top * (1 - sy) + bottom * sy
}

function diamond(cx: number, cy: number): string {
  return `M${cx} ${cy - CELL_HALF_HEIGHT}L${cx + CELL_HALF_WIDTH} ${cy}L${cx} ${cy + CELL_HALF_HEIGHT}L${cx - CELL_HALF_WIDTH} ${cy}Z`
}

function buildCells(width: number, height: number, seed: number, variant: LatticeVariant) {
  const random = mulberry32(seed)
  const bandPaths: string[][] = variant.bands.map(() => [])
  const bright: string[] = []
  const columns = Math.ceil(width / CELL_HALF_WIDTH) + 1
  const rows = Math.ceil(height / CELL_HALF_HEIGHT) + 1

  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      if ((row + column) % 2 === 0) continue
      const cx = column * CELL_HALF_WIDTH
      const cy = row * CELL_HALF_HEIGHT
      const value = 0.65 * smoothNoise(column / NOISE_SCALE, row / NOISE_SCALE, seed) + 0.35 * random()
      const span = cx / width

      if (
        value > variant.bands[variant.bands.length - 1].threshold &&
        span >= variant.brightSpan[0] &&
        span <= variant.brightSpan[1] &&
        random() < variant.brightChance
      ) {
        bright.push(diamond(cx, cy))
        continue
      }

      for (let band = variant.bands.length - 1; band >= 0; band--) {
        if (value > variant.bands[band].threshold) {
          bandPaths[band].push(diamond(cx, cy))
          break
        }
      }
    }
  }

  return { bands: bandPaths.map((paths) => paths.join('')), bright: bright.join('') }
}

interface LatticeProps {
  variant: keyof typeof variants
  seed: number
  /** Drawing size in px; the SVG is cropped, never stretched. */
  width?: number
  height?: number
  className?: string
}

export function Lattice({ variant, seed, width = 1600, height = 900, className }: LatticeProps) {
  const patternId = useId()
  const config: LatticeVariant = variants[variant]
  const cells = useMemo(() => buildCells(width, height, seed, config), [width, height, seed, config])

  return (
    <div aria-hidden className={cn('pointer-events-none absolute overflow-hidden', className)}>
      <svg
        aria-hidden="true"
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="absolute top-0 right-0 fill-text stroke-text"
      >
        <defs>
          <pattern
            id={patternId}
            width={CELL_HALF_WIDTH * 2}
            height={CELL_HALF_HEIGHT * 2}
            patternUnits="userSpaceOnUse"
          >
            <path
              d={`M0 0L${CELL_HALF_WIDTH * 2} ${CELL_HALF_HEIGHT * 2}M0 ${CELL_HALF_HEIGHT * 2}L${CELL_HALF_WIDTH * 2} 0`}
              fill="none"
              strokeOpacity={0.07}
              strokeWidth={1}
            />
          </pattern>
        </defs>
        <rect width={width} height={height} fill={`url(#${patternId})`} stroke="none" />
        {cells.bands.map((d, band) => (
          <path key={config.bands[band].threshold} d={d} fillOpacity={config.bands[band].opacity} stroke="none" />
        ))}
        <path d={cells.bright} fillOpacity={config.brightOpacity} stroke="none" />
      </svg>
      {config.fades.map((fade) => (
        <div key={fade} className="absolute inset-0" style={{ backgroundImage: fade }} />
      ))}
    </div>
  )
}
