import type { Config } from 'tailwindcss';

const tailwind_config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#4f46e5',
          hover: '#4338ca',
          foreground: '#ffffff',
        },
        secondary: {
          DEFAULT: '#94a3b8',
          muted: '#64748b',
        },
        surface: {
          DEFAULT: '#0f172a',
          card: '#1e293b',
          border: '#334155',
        },
        success: {
          DEFAULT: '#10b981',
          muted: '#065f46',
        },
        danger: {
          DEFAULT: '#ef4444',
          hover: '#dc2626',
          muted: '#7f1d1d',
        },
        warning: {
          DEFAULT: '#f59e0b',
        },
      },
    },
  },
  plugins: [],
};

export default tailwind_config;
