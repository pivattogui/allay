import { type ClassValue, clsx } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

// The type scale uses numeric names (`text-13`), which tailwind-merge would
// otherwise read as a text color and drop next to `text-muted`.
const twMerge = extendTailwindMerge({
  override: {
    theme: {
      colors: [
        'transparent',
        'current',
        'black',
        'bg',
        'panel',
        'well',
        'hover',
        'raised',
        'border',
        'border-strong',
        'text',
        'text-2',
        'muted',
        'faint',
        'ok',
        'ok-soft',
        'ok-border',
        'bad',
        'bad-soft',
        'bad-border',
        'on-bad',
        'frame',
      ],
    },
    classGroups: {
      'font-size': [{ text: ['12', '13', '14', '16', '18', '22', '28', '32', '96'] }],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
