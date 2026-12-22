const token = (name) => `rgb(var(--${name}) / <alpha-value>)`

// Sizes in rem, line-heights unitless. The scale is closed: anything off it
// should be a design decision, not a one-off class.
const fontSize = {
  12: ['0.75rem', { lineHeight: '1.4' }],
  13: ['0.8125rem', { lineHeight: '1.4' }],
  14: ['0.875rem', { lineHeight: '1.4' }],
  16: ['1rem', { lineHeight: '1.5' }],
  18: ['1.125rem', { lineHeight: '1.3' }],
  22: ['1.375rem', { lineHeight: '1.3' }],
  28: ['1.75rem', { lineHeight: '1.2' }],
  32: ['2rem', { lineHeight: '1.1', letterSpacing: '-0.02em' }],
  96: ['6rem', { lineHeight: '1' }],
}

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  future: {
    hoverOnlyWhenSupported: true,
  },
  theme: {
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      black: '#000000',
      bg: token('bg'),
      panel: token('panel'),
      well: token('well'),
      hover: token('hover'),
      raised: token('raised'),
      border: token('border'),
      'border-strong': token('border-strong'),
      text: token('text'),
      'text-2': token('text-2'),
      muted: token('muted'),
      faint: token('faint'),
      ok: token('ok'),
      'ok-soft': token('ok-soft'),
      'ok-border': token('ok-border'),
      bad: token('bad'),
      'bad-soft': token('bad-soft'),
      'bad-border': token('bad-border'),
      'on-bad': token('on-bad'),
      frame: token('frame'),
    },
    fontFamily: {
      sans: 'var(--font-sans)',
      mono: 'var(--font-mono)',
    },
    fontSize,
    fontWeight: {
      normal: '400',
      medium: '500',
      bold: '700',
    },
    borderRadius: {
      none: '0',
      xs: '0.0625rem',
      chip: '0.25rem',
      control: '0.375rem',
      switcher: '0.5rem',
      card: '0.625rem',
      panel: '0.75rem',
      full: '9999px',
    },
    boxShadow: {
      none: 'none',
    },
    extend: {
      lineHeight: {
        log: '1.7',
      },
      width: {
        sidebar: 'var(--sidebar-width)',
        'sidebar-collapsed': 'var(--sidebar-width-collapsed)',
      },
      maxWidth: {
        form: '40rem',
        column: '25rem',
      },
      transitionDuration: {
        fast: '120ms',
      },
      animation: {
        'overlay-in': 'overlay-in 150ms ease-out',
        'content-in': 'content-in 150ms ease-out',
        skeleton: 'skeleton-pulse 1.6s ease-in-out infinite',
        spin: 'spin 1s linear infinite',
      },
    },
  },
  plugins: [],
}
