/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        up: '#16a34a',
        down: '#e11d48',
        degraded: '#ca8a04',
        paused: '#94a3b8',
        navy: {
          950: '#0a0f1a',
          900: '#0f1729',
          800: '#151f35',
          700: '#1e2d4a',
        },
        accent: {
          400: '#2dd4bf',
          500: '#14b8a6',
          600: '#0d9488',
          700: '#0f766e',
        },
        surface: 'var(--cabinet-bg)',
        sidebar: 'var(--color-sidebar-bg)',
        ink: 'var(--cabinet-ink)',
        muted: 'var(--cabinet-muted)',
        panel: 'var(--cabinet-panel)',
        line: 'var(--cabinet-line)',
        brand: {
          50: '#f0fdfa',
          100: '#ccfbf1',
          200: '#99f6e4',
          500: '#14b8a6',
          600: '#0d9488',
          700: '#0f766e',
        },
      },
      fontFamily: {
        sans: [
          'DM Sans',
          'Manrope',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'sans-serif',
        ],
        display: ['Instrument Serif', 'Syne', 'Georgia', 'serif'],
        landing: ['Manrope', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 3px 0 rgb(15 23 41 / 0.06), 0 0 0 1px rgb(15 23 41 / 0.04)',
        'card-hover': '0 8px 24px -4px rgb(6 182 212 / 0.12), 0 0 0 1px rgb(6 182 212 / 0.08)',
        topbar: '0 1px 0 0 rgb(15 23 41 / 0.06)',
        glow: '0 0 20px -4px rgb(34 211 238 / 0.45)',
      },
      backgroundImage: {
        'aurora': 'var(--gradient-aurora)',
        'brand-gradient': 'linear-gradient(135deg, #06b6d4 0%, #22d3ee 50%, #0891b2 100%)',
      },
      animation: {
        'pulse-ring': 'pulse-ring 2s cubic-bezier(0.4, 0, 0.6,  1) infinite',
        'aurora-shift': 'aurora-shift 12s ease-in-out infinite alternate',
      },
      keyframes: {
        'pulse-ring': {
          '0%, 100%': { transform: 'scale(1)', opacity: '0.6' },
          '50%': { transform: 'scale(1.35)', opacity: '0' },
        },
        'aurora-shift': {
          '0%': { transform: 'translate(0, 0) scale(1)' },
          '100%': { transform: 'translate(4%, -2%) scale(1.05)' },
        },
      },
    },
  },
  plugins: [],
}
