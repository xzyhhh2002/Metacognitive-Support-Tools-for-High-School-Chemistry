/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef6ff',
          100: '#d9ebff',
          200: '#bcdcff',
          300: '#8ec5ff',
          400: '#59a4ff',
          500: '#2f83f7',
          600: '#1a64e0',
          700: '#164fb4',
          800: '#16418f',
          900: '#173a72',
          950: '#0f2450',
        },
        ink: {
          500: '#4a5a72',
          600: '#374559',
          700: '#273447',
          800: '#1b2637',
          900: '#121b28',
        },
        mist: '#f4f8fd',
        line: '#e2ebf6',
      },
      fontFamily: {
        sans: [
          '"Inter"',
          '"Noto Sans SC"',
          '"PingFang SC"',
          '"Microsoft YaHei"',
          'system-ui',
          '-apple-system',
          'sans-serif',
        ],
      },
      boxShadow: {
        card: '0 1px 2px rgba(15, 36, 80, 0.04), 0 8px 24px -12px rgba(15, 36, 80, 0.16)',
        lift: '0 2px 4px rgba(15, 36, 80, 0.05), 0 18px 40px -16px rgba(15, 36, 80, 0.22)',
      },
      borderRadius: {
        xl2: '1.25rem',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'pulse-dot': {
          '0%, 80%, 100%': { opacity: '0.25', transform: 'scale(0.8)' },
          '40%': { opacity: '1', transform: 'scale(1)' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.28s ease-out both',
        'pulse-dot': 'pulse-dot 1.2s infinite ease-in-out',
      },
    },
  },
  plugins: [],
};