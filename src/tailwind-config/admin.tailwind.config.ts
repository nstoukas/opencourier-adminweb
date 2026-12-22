import type { Config } from 'tailwindcss'
import { opencourierTheme } from './opencourier-theme'

const config: Config = {
  darkMode: ['class'],
  content: ['./src/**/*.{ts,tsx}', '../../packages/**/*.{js,ts,jsx,tsx}'],
  theme: {
    container: {
      center: true,
      padding: '2rem',
      screens: {
        '2xl': '1400px',
      },
    },
    extend: {
      // The design's colours, corners and sizes, generated from its tokens (spec 0082). `...` copies every
      // key of that object into this one, so a design change never needs an edit here.
      ...opencourierTheme,
      keyframes: {
        'accordion-down': {
          from: { height: '0' },
          to: { height: 'var(--radix-accordion-content-height)' },
        },
        'accordion-up': {
          from: { height: 'var(--radix-accordion-content-height)' },
          to: { height: '0' },
        },
      },
      animation: {
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up': 'accordion-up 0.2s ease-out',
      },
      content: {
        empty: '""',
      },
      minWidth: {
        modal: '520px',
      },
      width: {
        'large-modal': '750px',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
}
export default config
