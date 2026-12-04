/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        sus: {
          50: '#eef7f4',
          100: '#d5ebe4',
          600: '#0b6b53',
          700: '#085340',
          800: '#063f31',
          900: '#042a21',
        },
        civico: {
          50: '#f0f5fa',
          600: '#144c8a',
          700: '#0f3a6b',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
