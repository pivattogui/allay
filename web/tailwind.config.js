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
      transitionTimingFunction: {
        // Stand-in for a zero-bounce spring: things with weight (thumbs, sheets) settle on it.
        settle: 'cubic-bezier(0.2, 0, 0, 1)',
      },
      // Exits are shorter and smaller than their enters. Sizes set the duration:
      // tooltips 150ms, menus 250ms, dialogs and sheets 350-400ms.
      animation: {
        'overlay-in': 'fade-in 250ms ease-out',
        'overlay-out': 'fade-out 150ms ease-out forwards',
        'tooltip-in': 'popover-in 150ms ease-out',
        'tooltip-out': 'popover-out 100ms ease-out forwards',
        'popover-in': 'popover-in 250ms ease-out',
        'popover-out': 'popover-out 150ms ease-out forwards',
        'dialog-in': 'dialog-in 350ms cubic-bezier(0.2, 0, 0, 1)',
        'dialog-out': 'dialog-out 150ms ease-out forwards',
        'sheet-in': 'sheet-in 400ms cubic-bezier(0.2, 0, 0, 1)',
        'sheet-out': 'sheet-out 200ms ease-out forwards',
        'rise-in': 'rise-in 300ms ease-out both',
        'state-pulse': 'state-pulse 1.2s linear infinite',
        skeleton: 'skeleton-pulse 1.6s ease-in-out infinite',
        spin: 'spin 1s linear infinite',
      },
    },
  },
  plugins: [],
}
