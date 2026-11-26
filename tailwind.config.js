const v = (name) => `rgb(var(--c-${name}) / <alpha-value>)`

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        base: v('base'),
        surface: v('surface'),
        elevated: v('elevated'),
        border: v('border'),
        accent: {
          DEFAULT: v('blue'),
          blue: v('blue'),
          green: v('green'),
          red: v('red'),
          amber: v('amber'),
        },
        txt: {
          primary: v('txt'),
          secondary: v('txt2'),
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
