/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // 品牌色：砖红。用于主按钮与当前选中项
        brand: {
          50: '#F7EEEA',
          100: '#EFDCD5',
          200: '#E0C2B7',
          300: '#CB9E8E',
          400: '#AB6E5A',
          500: '#9E5240',
          600: '#913F2D',
          700: '#7A3425',
          800: '#632A1E',
          900: '#4E2118',
          950: '#2E130D',
        },
        // 文字：墨黑 → 深灰褐 → 更浅的辅助灰
        ink: {
          300: '#A39C8E',
          400: '#8A8376',
          500: '#625D53',
          600: '#4E4940',
          700: '#3B372F',
          800: '#2E2A24',
          900: '#24251F',
        },
        // 页面底色：暖纸白
        paper: '#FAF7F0',
        // 细分隔线
        line: '#D6CDBD',
        // 极浅的填充（表格斑马、引用底）
        mist: '#F3EEE3',
      },
      fontFamily: {
        // 标题、题干、学生原话
        serif: [
          '"Source Han Serif SC"',
          '"Noto Serif SC"',
          '"Songti SC"',
          '"SimSun"',
          'Georgia',
          'serif',
        ],
        // 导航、题号、输入框、按钮、统计数字
        sans: [
          '-apple-system',
          'system-ui',
          '"PingFang SC"',
          '"Microsoft YaHei"',
          '"Noto Sans SC"',
          'sans-serif',
        ],
      },
      boxShadow: {
        // 瑞士网格：靠细线与留白分区，不用投影
        card: 'none',
        lift: 'none',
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
