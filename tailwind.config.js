/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/renderer/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Noto Sans KR"', 'sans-serif'],
      },
      colors: {
        primary: {
          DEFAULT: '#F97E32',
          light: '#FFCF74',
          dark: '#FFB935',
        },
        surface: {
          bg: '#F5F5F5',
          card: '#FFFFFF',
          search: '#EAEAEA',
        },
        'status-pending': '#E5E5E5',
        'status-pending-border': '#C4C4C4',
        'status-feedback': '#FFCF74',
        'status-feedback-border': '#FFB935',
        'pin-pending': '#BDBDBD',
        'pin-pending-hover': '#9E9E9E',
        'pin-feedback': '#FDBA74',
        'pin-feedback-hover': '#E85D1E',
      },
      fontSize: {
        'system': ['calc(1rem * var(--system-font-size, 100) / 100)', { lineHeight: '1.5' }],
        'chat': ['calc(0.875rem * var(--chat-font-size, 100) / 100)', { lineHeight: '1.5' }],
      },
    },
  },
  plugins: [],
}
