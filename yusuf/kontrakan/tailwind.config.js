/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: { sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'] },
      colors: {
        forest: { DEFAULT: '#315B46', 900: '#1F3B2D', 800: '#27493A', 950: '#14241B' },
        cream: '#F8F3E9',
        orange: '#E99B65',
        lilac: '#888DCB',
      },
      borderRadius: { slip: '14px' },
    },
  },
  plugins: [],
}
